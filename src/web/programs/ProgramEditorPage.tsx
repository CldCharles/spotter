import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Plus } from 'lucide-react';
import type { ExerciseInfo } from '../exercises/ExercisesContext';
import type { PlannedExercise, Program } from '../../shared/schemas';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api, describeError } from '../lib/api';
import { useResource } from '../lib/useResource';
import { LoadError } from '../components/LoadError';
import { loadPrograms } from './loadPrograms';
import { AlternativesSheet } from '../exercises/AlternativesSheet';
import { ExercisePicker } from './ExercisePicker';
import { PlannedExerciseEditor } from './PlannedExerciseEditor';
import { invalidMessage } from '../lib/validate';
import { useI18n } from '../i18n/LanguageContext';

const DEFAULT_PLAN = { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 };

/** Route /programmes/nouveau or /programmes/:id: loads the program, then shows the form. */
export function ProgramEditorPage() {
  const { id } = useParams();
  const { resource, reload } = useResource(loadPrograms);
  const { t } = useI18n();

  if (!id) return <ProgramForm program={{ id: crypto.randomUUID(), name: '', exercises: [] }} isNew />;
  if (resource.status === 'loading') return <Message>{t.common.loading}</Message>;
  if (resource.status === 'error') return <LoadError error={resource.error} onRetry={reload} />;

  const program = resource.data.find(candidate => candidate.id === id);
  if (!program) return <Message tone="error">{t.programs.gone}</Message>;
  return <ProgramForm program={program} isNew={false} />;
}

interface ProgramFormProps {
  program: Pick<Program, 'id' | 'name' | 'exercises'>;
  isNew: boolean;
}

function ProgramForm({ program, isNew }: ProgramFormProps) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [name, setName] = useState(program.name);
  const [exercises, setExercises] = useState<PlannedExercise[]>(program.exercises);
  const [picking, setPicking] = useState(false);
  const [replacing, setReplacing] = useState<number | null>(null);
  const exerciseIds = useMemo(() => exercises.map(plan => plan.exerciseId), [exercises]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateAt = (index: number, changes: Partial<PlannedExercise>) =>
    setExercises(list => list.map((plan, i) => (i === index ? { ...plan, ...changes } : plan)));

  const move = (index: number, offset: -1 | 1) =>
    setExercises(list => {
      const next = [...list];
      [next[index], next[index + offset]] = [next[index + offset]!, next[index]!];
      return next;
    });

  function add(exercise: ExerciseInfo) {
    setExercises(list => [...list, { exerciseId: exercise.id, ...DEFAULT_PLAN }]);
    setPicking(false);
  }

  function replace(exercise: ExerciseInfo) {
    if (replacing !== null) updateAt(replacing, { exerciseId: exercise.id });
    setReplacing(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget as HTMLFormElement);
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    setError('');
    try {
      await api.saveProgram(program.id, { name, exercises });
      navigate('/programmes');
    } catch (failure) {
      setError(t.common.saveFailed(describeError(failure)));
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(t.programs.confirmDelete(program.name))) return;
    await api.deleteProgram(program.id).catch(() => undefined);
    navigate('/programmes');
  }

  return (
    <form noValidate onSubmit={save}>
      <PageHeader title={isNew ? t.programs.new : t.programs.edit} back="/programmes" />
      <label className="mb-4 block space-y-1">
        <span className="text-sm text-muted">{t.programs.name}</span>
        <input
          required
          maxLength={60}
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder={t.programs.namePlaceholder}
          className="min-h-12 w-full rounded-xl bg-surface px-4 text-lg outline-none placeholder:text-muted"
        />
      </label>

      <ol className="space-y-3">
        {exercises.map((plan, index) => (
          <li key={`${plan.exerciseId}-${index}`}>
            <PlannedExerciseEditor
              plan={plan}
              position={index + 1}
              isFirst={index === 0}
              isLast={index === exercises.length - 1}
              onChange={changes => updateAt(index, changes)}
              onMove={offset => move(index, offset)}
              onRemove={() => setExercises(list => list.filter((_, i) => i !== index))}
              onReplace={() => setReplacing(index)}
            />
          </li>
        ))}
      </ol>

      <Button className="mt-3 w-full" onClick={() => setPicking(true)} disabled={exercises.length >= 20}>
        <Plus size={20} /> {t.programs.addExercise}
      </Button>

      <div className="mt-6 grid gap-2">
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" disabled={saving || !name.trim() || exercises.length === 0}>
          {saving ? t.common.saving : t.common.save}
        </Button>
        {!isNew && <Button variant="danger" onClick={remove}>{t.programs.delete}</Button>}
      </div>

      {picking && <ExercisePicker onPick={add} onClose={() => setPicking(false)} />}
      {replacing !== null && exercises[replacing] && (
        <AlternativesSheet exerciseId={exercises[replacing].exerciseId} excluded={exerciseIds} onPick={replace} onClose={() => setReplacing(null)} />
      )}
    </form>
  );
}
