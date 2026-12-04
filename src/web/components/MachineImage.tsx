import { useState } from 'react';
import { machineImage } from '../../shared/machine-images';
import { useExercises } from '../exercises/ExercisesContext';

interface MachineImageProps {
  exerciseId: string;
  /** Tailwind size class, e.g. "size-14". */
  size: string;
}

/** Photo of the machine, loaded from Gymbox. Shows nothing if there is none or it fails. */
export function MachineImage({ exerciseId, size }: MachineImageProps) {
  const [failed, setFailed] = useState(false);
  const { showImage } = useExercises();
  const src = showImage(exerciseId) ? machineImage(exerciseId) : undefined;
  if (!src || failed) return null;

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${size} shrink-0 rounded-xl bg-white object-contain p-1`}
    />
  );
}
