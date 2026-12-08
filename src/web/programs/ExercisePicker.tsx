import { useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from '../../shared/catalog';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { ExerciseRow } from '../exercises/ExerciseRow';
import { useExercises, type ExerciseInfo } from '../exercises/ExercisesContext';
import { describeError } from '../lib/api';
import { equipmentLabel, muscleLabel } from '../lib/format';
import { useI18n } from '../i18n/LanguageContext';
import { invalidMessage } from '../lib/validate';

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
  const { t } = useI18n();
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
    <div role="dialog" aria-modal="true" aria-label={t.picker.title} className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-lg items-center gap-2 p-4 pb-2">
        <input
          type="search"
          placeholder={t.picker.search}
          value={query}
          onChange={event => setQuery(event.target.value)}
          className="min-h-12 flex-1 rounded-xl bg-surface px-4 outline-none placeholder:text-muted"
        />
        <button type="button" onClick={onClose} aria-label={t.common.close} className="grid size-12 place-items-center text-muted"><X size={24} /></button>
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
              {muscleLabel(value)}
            </button>
          ))}
        </div>
      )}
      <ul className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
        {results.map(exercise => (
          <li key={exercise.id}>
            <ExerciseRow exercise={exercise} onPick={onPick} />
          </li>
        ))}
        {results.length === 0 && <li className="py-6 text-center text-muted">{t.picker.none}</li>}
        <li className="py-4">
          {creating
            ? <CreateExercise name={query} muscle={muscle} onCreated={onPick} onCancel={() => setCreating(false)} />
            : <Button className="w-full" onClick={() => setCreating(true)}><Plus size={18} /> {t.picker.create}</Button>}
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
  const { t } = useI18n();
  const [error, setError] = useState('');
  const select = 'min-h-12 w-full rounded-xl bg-surface px-3 outline-none';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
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
      setError(t.picker.failed(describeError(failure)));
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-2 rounded-2xl bg-surface p-3">
      <p className="font-medium">{t.picker.newTitle}</p>
      <input name="name" required maxLength={60} defaultValue={name} placeholder={t.picker.name} className="min-h-12 w-full rounded-xl bg-raised px-4 outline-none placeholder:text-muted" />
      <div className="grid grid-cols-2 gap-2">
        <select name="muscle" defaultValue={muscle} aria-label={t.picker.muscle} className={`${select} bg-raised`}>
          {MUSCLES.map(value => <option key={value} value={value}>{muscleLabel(value)}</option>)}
        </select>
        <select name="equipment" defaultValue="dumbbell" aria-label={t.picker.equipment} className={`${select} bg-raised`}>
          {EQUIPMENT.map(value => <option key={value} value={value}>{equipmentLabel(value)}</option>)}
        </select>
      </div>
      {error && <Message tone="error">{error}</Message>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={onCancel}>{t.common.cancel}</Button>
        <Button type="submit" variant="primary">{t.picker.submit}</Button>
      </div>
    </form>
  );
}
