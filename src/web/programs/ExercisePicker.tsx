import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { CATALOG, MUSCLES, type Exercise, type Muscle } from '../../shared/catalog';
import { MachineImage } from '../components/MachineImage';
import { MUSCLE_LABELS } from '../lib/format';

interface ExercisePickerProps {
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}

/** Full-screen list of the gym's exercises, filtered by muscle group or by name. */
export function ExercisePicker({ onPick, onClose }: ExercisePickerProps) {
  const [muscle, setMuscle] = useState<Muscle>('chest');
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    // A search looks through every muscle group; otherwise show the selected one.
    if (search) return CATALOG.filter(exercise => `${exercise.name} ${exercise.machine ?? ''}`.toLowerCase().includes(search));
    return CATALOG.filter(exercise => exercise.muscle === muscle);
  }, [muscle, query]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Choisir un exercice" className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-lg items-center gap-2 p-4 pb-2">
        <input
          type="search"
          placeholder="Rechercher une machine…"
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
                <span className="text-sm text-muted">{exercise.machine ?? 'Poids du corps / matériel libre'}</span>
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="py-6 text-center text-muted">Aucun exercice trouvé.</li>}
      </ul>
    </div>
  );
}
