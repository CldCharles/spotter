import { api } from '../lib/api';
import { loadPrograms } from './loadPrograms';

/**
 * Replaces an exercise in a saved program, keeping its sets, reps and rest.
 * `position` is where the workout found it; if the program changed since, the first
 * occurrence of the exercise is used. Returns false when the program or the exercise is gone.
 * Needs a connection: throws without one.
 */
export async function replaceInProgram(programId: string, position: number, fromId: string, toId: string): Promise<boolean> {
  const program = (await api.programs()).find(candidate => candidate.id === programId);
  const at = !program ? -1
    : program.exercises[position]?.exerciseId === fromId ? position
    : program.exercises.findIndex(plan => plan.exerciseId === fromId);
  if (!program || at === -1) return false;

  const exercises = program.exercises.map((plan, index) => (index === at ? { ...plan, exerciseId: toId } : plan));
  await api.saveProgram(program.id, { name: program.name, exercises });
  await loadPrograms().catch(() => undefined); // keep the copy on the phone up to date
  return true;
}
