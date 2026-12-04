import { useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from '../../shared/catalog';
import { Button } from '../components/Button';
import { MachineImage } from '../components/MachineImage';
import { Message } from '../components/Message';
import { useExercises, type ExerciseInfo } from '../exercises/ExercisesContext';
import { describeError } from '../lib/api';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '../lib/format';

interface ExercisePickerProps {
  onPick: (exercise: ExerciseInfo) => void;
  onClose: () => void;
}

/**
 * Full-screen list of the exercises for the user's gym, filtered by muscle group or by name.
 * An exercise that is not listed can be created on the spot.
 */
export function ExercisePicker({ onPick, onClose }: ExercisePickerProps) {
  const { choices, note } = useExercises();
  const [muscle, setMuscle] = useState<Muscle>('chest');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    // A search looks through every muscle group; otherwise show the selected one.
    if (search) return choices.filter(exercise => `${exercise.name} ${note(exercise.id) ?? ''}`.toLowerCase().includes(search));
    return choices.filter(exercise => exercise.muscle === muscle);
  }, [choices, muscle, query, note]);

  // Rendered at the end of the page, outside the program form: a form inside a form is invalid,
  // and the browser would submit the wrong one.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Choisir un exercice" className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-lg items-center gap-2 p-4 pb-2">
        <input
          type="search"
          placeholder="Rechercher un exercice…"
          value={query}
          onChange={event => setQuery(event.target.value)}
          className="min-h-12 flex-1 rounded-xl bg-surface px-4 outline-none placeholder:text-muted"
        />
        <button type="button" onClick={onClose} aria-label="Fermer" className="grid size-12 place-items-center text-muted"><X size={24} /></button>
      </div>
      {!query && (
        <div className="mx-auto flex w-full max-w-lg gap-2 overflow-x-auto px-4 pb-2">
          {MUSCLES.map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={muscle === value}
              onClick={() => setMuscle(value)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-sm ${muscle === value ? 'bg-accent text-accent-ink' : 'bg-surface text-muted'}`}
            >
              {MUSCLE_LABELS[value]}
            </button>
          ))}
        </div>
      )}
      <ul className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
        {results.map(exercise => (
          <li key={exercise.id}>
            <button type="button" onClick={() => onPick(exercise)} className="flex min-h-16 w-full items-center gap-3 border-b border-line py-2 text-left active:bg-surface">
              <MachineImage exerciseId={exercise.id} size="size-14" />
              <span className="min-w-0">
                <span className="block">{exercise.name}</span>
                <span className="text-sm text-muted">
                  {exercise.custom ? `Mon exercice · ${EQUIPMENT_LABELS[exercise.equipment]}` : note(exercise.id) ?? EQUIPMENT_LABELS[exercise.equipment]}
                </span>
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="py-6 text-center text-muted">Aucun exercice trouvé.</li>}
        <li className="py-4">
          {creating
            ? <CreateExercise name={query} muscle={muscle} onCreated={onPick} onCancel={() => setCreating(false)} />
            : <Button className="w-full" onClick={() => setCreating(true)}><Plus size={18} /> Créer un exercice</Button>}
        </li>
      </ul>
    </div>,
    document.body,
  );
}

interface CreateExerciseProps {
  name: string;
  muscle: Muscle;
  onCreated: (exercise: ExerciseInfo) => void;
  onCancel: () => void;
}

/** An exercise missing from the catalog: name, muscle group and equipment are enough. */
function CreateExercise({ name, muscle, onCreated, onCancel }: CreateExerciseProps) {
  const { saveCustom } = useExercises();
  const [error, setError] = useState('');
  const select = 'min-h-12 w-full rounded-xl bg-surface px-3 outline-none';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation(); // React events cross portals: do not also submit the program form
    const data = new FormData(event.currentTarget);
    try {
      const saved = await saveCustom({
        name: String(data.get('name')),
        muscle: data.get('muscle') as Muscle,
        equipment: data.get('equipment') as Equipment,
        pattern: null,
      });
      onCreated({ ...saved, custom: true });
    } catch (failure) {
      setError(`Création impossible. ${describeError(failure)}`);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl bg-surface p-3">
      <p className="font-medium">Nouvel exercice</p>
      <input name="name" required maxLength={60} defaultValue={name} placeholder="Nom de l’exercice" className="min-h-12 w-full rounded-xl bg-raised px-4 outline-none placeholder:text-muted" />
      <div className="grid grid-cols-2 gap-2">
        <select name="muscle" defaultValue={muscle} aria-label="Groupe musculaire" className={`${select} bg-raised`}>
          {MUSCLES.map(value => <option key={value} value={value}>{MUSCLE_LABELS[value]}</option>)}
        </select>
        <select name="equipment" defaultValue="dumbbell" aria-label="Matériel" className={`${select} bg-raised`}>
          {EQUIPMENT.map(value => <option key={value} value={value}>{EQUIPMENT_LABELS[value]}</option>)}
        </select>
      </div>
      {error && <Message tone="error">{error}</Message>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={onCancel}>Annuler</Button>
        <Button type="submit" variant="primary">Créer</Button>
      </div>
    </form>
  );
}
