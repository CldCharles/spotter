import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { canReplace, currentExerciseIndex } from './activeWorkout';
import { ExerciseCard } from './ExerciseCard';
import { ReplaceExercise } from './ReplaceExercise';
import { RestTimerBar } from './RestTimerBar';
import { useRestTimer } from './RestTimerContext';
import { useWakeLock } from './useWakeLock';
import { useWorkout } from './WorkoutContext';

// The whole workout on one scrolling screen: done exercises above, the current one open,
// the next ones below. Tapping another exercise opens it instead (to change the order).

export function WorkoutPage() {
  const { workout, update, finish, discard } = useWorkout();
  const rest = useRestTimer();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<number | null>(null);
  const [replacing, setReplacing] = useState<number | null>(null);
  const openCard = useRef<HTMLLIElement>(null);
  useWakeLock();

  const current = workout ? currentExerciseIndex(workout) : -1;
  const open = chosen ?? current;

  // When another exercise opens, bring it into view (not on the first display).
  const previousOpen = useRef(open);
  useEffect(() => {
    if (previousOpen.current !== open) openCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    previousOpen.current = open;
  }, [open]);

  if (!workout) return <Navigate to="/" replace />;

  const done = current === -1;

  async function handleFinish() {
    const incomplete = !done && !window.confirm('Des séries ne sont pas validées. Terminer quand même ?');
    if (incomplete) return;
    rest.stop();
    if (await finish()) navigate('/');
    else if (window.confirm('Aucune série validée. Abandonner la séance ?')) handleDiscard();
  }

  function handleDiscard() {
    rest.stop();
    discard();
    navigate('/');
  }

  return (
    <>
      <PageHeader title={workout.programName} subtitle={done ? 'Toutes les séries sont faites' : `Exercice ${current + 1} sur ${workout.exercises.length}`} />
      <ol className="space-y-3">
        {workout.exercises.map((exercise, index) => (
          <li key={index} ref={index === open ? openCard : undefined} className="scroll-mt-4 scroll-mb-48">
            <ExerciseCard
              exercise={exercise}
              open={index === open}
              onOpen={() => setChosen(index)}
              onEditSet={(set, changes) => update({ type: 'edit-set', exercise: index, set, changes })}
              onCompleteSet={set => {
                update({ type: 'complete-set', exercise: index, set });
                rest.start(exercise.plan.restSeconds);
                // Last set of this exercise: let the next one open by itself.
                if (exercise.sets.filter(s => !s.done).length === 1) setChosen(null);
              }}
              onReopenSet={set => update({ type: 'reopen-set', exercise: index, set })}
              onAddSet={() => update({ type: 'add-set', exercise: index })}
              onRemoveSet={() => update({ type: 'remove-set', exercise: index })}
              onReplace={canReplace(exercise) ? () => setReplacing(index) : undefined}
            />
          </li>
        ))}
      </ol>
      {done && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-accent-soft p-4">
          <Avatar pose="happy" className="size-16 shrink-0" />
          <p className="font-medium">Toutes les séries sont faites, bien joué !</p>
        </div>
      )}
      <div className="mt-6 grid gap-2">
        <Button variant={done ? 'primary' : 'secondary'} onClick={handleFinish}>Terminer la séance</Button>
        <Button variant="ghost" onClick={() => { if (window.confirm('Abandonner la séance ? Les séries ne seront pas enregistrées.')) handleDiscard(); }}>
          Abandonner
        </Button>
      </div>
      <RestTimerBar />
      {replacing !== null && <ReplaceExercise index={replacing} onClose={() => setReplacing(null)} />}
    </>
  );
}
