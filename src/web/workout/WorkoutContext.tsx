import { createContext, use, useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import type { Program } from '../../shared/schemas';
import { api } from '../lib/api';
import { readJson, writeJson } from '../lib/storage';
import { createWorkout, toWorkoutInput, workoutReducer, type ActiveWorkout, type WorkoutAction } from './activeWorkout';
import { addToOutbox, flushOutbox, pendingWorkouts } from './outbox';
import { useExercises } from '../exercises/ExercisesContext';

// The workout in progress, shared by every screen. It is saved on the phone after each
// change, so the app can be closed, reloaded or offline mid-session without losing a set.

const KEY = 'spotter.active-workout';

type SetAction = Extract<WorkoutAction, { exercise: number }>;

interface WorkoutContextValue {
  workout: ActiveWorkout | null;
  /** Finished workouts not yet received by the server. */
  pendingCount: number;
  start: (program: Program) => Promise<void>;
  update: (action: SetAction) => void;
  /** Saves the done sets. Returns false when there is nothing to save. */
  finish: () => Promise<boolean>;
  discard: () => void;
  sync: () => Promise<void>;
}

const WorkoutContext = createContext<WorkoutContextValue | null>(null);

export function WorkoutProvider({ children }: { children: ReactNode }) {
  const { equipmentOf } = useExercises();
  const [workout, dispatch] = useReducer(workoutReducer, null, () => readJson<ActiveWorkout | null>(KEY, null));
  const [pendingCount, setPendingCount] = useState(() => pendingWorkouts().length);

  useEffect(() => writeJson(KEY, workout), [workout]);

  const sync = useCallback(async () => setPendingCount(await flushOutbox()), []);

  // Send what is waiting when the app opens and whenever the connection comes back.
  useEffect(() => {
    void sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [sync]);

  const value = useMemo<WorkoutContextValue>(() => ({
    workout,
    pendingCount,
    start: async program => {
      // Without a connection, start anyway: only the "last time" hints are missing.
      const last = await api.lastPerformances().catch(() => ({}));
      dispatch({ type: 'start', workout: createWorkout(program, last, equipmentOf) });
    },
    update: action => dispatch(action),
    finish: async () => {
      if (!workout) return false;
      const input = toWorkoutInput(workout);
      if (!input) return false;
      addToOutbox({ id: workout.id, workout: input });
      dispatch({ type: 'end' });
      void sync(); // in the background: the workout is already safe in the outbox
      return true;
    },
    discard: () => dispatch({ type: 'end' }),
    sync,
  }), [workout, pendingCount, sync, equipmentOf]);

  return <WorkoutContext value={value}>{children}</WorkoutContext>;
}

export function useWorkout() {
  const context = use(WorkoutContext);
  if (!context) throw new Error('useWorkout doit être utilisé dans <WorkoutProvider>.');
  return context;
}
