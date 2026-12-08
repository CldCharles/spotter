import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { catalogFor, findExercise, SINCHON_NOTES, type Equipment, type GymId } from '../../shared/catalog';
import { machineImage } from '../../shared/machine-images';
import { CUSTOM_PREFIX, type CustomExercise, type CustomExerciseInput } from '../../shared/schemas';
import { api } from '../lib/api';
import { useI18n } from '../i18n/LanguageContext';
import { readJson, writeJson } from '../lib/storage';
import type { ExerciseInfo } from './types';

// The exercises a user works with: the catalog for their gym, plus the exercises they created.
// Screens ask this context instead of the catalog, so a custom exercise shows up everywhere
// (programs, workouts, history, stats) like any other.
// Names are given in the language in use: generic exercises are translated by id, gym machines
// keep their maker's name (as on the gym floor), and a user's own exercises keep theirs.

export type { ExerciseInfo };

interface ExercisesValue {
  /** Exercises to choose from: the user's gym catalog, then their own. */
  choices: ExerciseInfo[];
  custom: CustomExercise[];
  /** Any exercise by id, including those of another gym found in an old workout. */
  find: (id: string) => ExerciseInfo | undefined;
  equipmentOf: (id: string) => Equipment;
  /** Where to find it in the user's gym (brand, equipment), if known. */
  note: (id: string) => string | undefined;
  /** Gymbox photos are shown to its members, and for its own machines. */
  showImage: (id: string) => boolean;
  saveCustom: (input: CustomExerciseInput, id?: string) => Promise<CustomExercise>;
  removeCustom: (id: string) => Promise<void>;
}

const KEY = 'spotter.exercises';
const ExercisesContext = createContext<ExercisesValue | null>(null);

const toInfo = (exercise: CustomExercise): ExerciseInfo => ({ ...exercise, custom: true });

export function ExercisesProvider({ gym, children }: { gym: GymId | null; children: ReactNode }) {
  const { t } = useI18n();
  // Kept on the phone too, so custom exercises keep their names without a signal.
  const [custom, setCustom] = useState<CustomExercise[]>(() => readJson<CustomExercise[]>(KEY, []));

  const store = useCallback((list: CustomExercise[]) => {
    setCustom(list);
    writeJson(KEY, list);
  }, []);

  useEffect(() => { api.customExercises().then(store).catch(() => undefined); }, [store]);

  const value = useMemo<ExercisesValue>(() => {
    const translate = (exercise: ExerciseInfo): ExerciseInfo => ({ ...exercise, name: t.exerciseNames[exercise.id] ?? exercise.name });
    const catalog = new Map(catalogFor(gym).map(exercise => [exercise.id, translate(exercise)]));
    const byId = new Map(custom.map(exercise => [exercise.id, toInfo(exercise)]));
    const find = (id: string): ExerciseInfo | undefined => {
      if (byId.has(id)) return byId.get(id);
      if (catalog.has(id)) return catalog.get(id);
      const other = findExercise(id); // another gym's machine, from an old workout
      return other && translate(other);
    };
    return {
      choices: [...catalog.values(), ...custom.map(toInfo)],
      custom,
      find,
      equipmentOf: id => find(id)?.equipment ?? 'other',
      note: id => {
        const exercise = find(id);
        if (exercise?.gym) return exercise.machine;
        const note = gym === 'gymbox-sinchon-1' ? SINCHON_NOTES[id] : undefined;
        return note && (t.gymNotes[note] ?? note);
      },
      showImage: id => !!machineImage(id) && (!!findExercise(id)?.gym || gym === 'gymbox-sinchon-1'),
      saveCustom: async (input, id = `${CUSTOM_PREFIX}${crypto.randomUUID()}`) => {
        const saved = await api.saveCustomExercise(id, input);
        store([...custom.filter(exercise => exercise.id !== id), saved]);
        return saved;
      },
      removeCustom: async id => {
        await api.deleteCustomExercise(id);
        store(custom.filter(exercise => exercise.id !== id));
      },
    };
  }, [custom, gym, store, t]);

  return <ExercisesContext value={value}>{children}</ExercisesContext>;
}

export function useExercises() {
  const context = use(ExercisesContext);
  if (!context) throw new Error('useExercises must be used within <ExercisesProvider>.');
  return context;
}
