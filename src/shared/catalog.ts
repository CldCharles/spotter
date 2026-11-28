// Exercises available at Gymbox Sinchon 1 (서울 서대문구 연세로 36).
//
// Source: Gymbox's public equipment search (gymboxx.com/machine), snapshot of November 2026.
// Only names and brands are reused, to recognise the machine in the gym: no images, no live calls.
// A machine that serves several movements (Smith machine, cable tower, racks) becomes one
// exercise per movement.

export const MUSCLES = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ['stack', 'plate', 'smith', 'cable', 'barbell', 'dumbbell', 'bodyweight'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  /** Brand and line, to find the machine on the gym floor. */
  machine?: string;
}

/** Smallest sensible load increase, in kg. Zero: progress with reps only. */
export const LOAD_STEP: Record<Equipment, number> = {
  stack: 5,
  plate: 5,
  smith: 5,
  cable: 5,
  barbell: 5,
  dumbbell: 2,
  bodyweight: 0,
};

type Row = [id: string, name: string, muscle: Muscle, machine?: string];

function group(equipment: Equipment, rows: Row[]): Exercise[] {
  return rows.map(([id, name, muscle, machine]) => ({ id, name, muscle, equipment, ...(machine ? { machine } : {}) }));
}

const HS = 'Hammer Strength';
const LF = 'Life Fitness Pro2';
const USP = 'USP Leverage';

export const CATALOG: readonly Exercise[] = [
  // Selectorised machines (pin in the weight stack).
  ...group('stack', [
    ['hs-mts-abdominal-crunch', 'Abdominal Crunch', 'core', `${HS} MTS`],
    ['lf-biceps-curl', 'Biceps Curl', 'arms', LF],
    ['lf-chest-press', 'Chest Press', 'chest', LF],
    ['lf-fixed-pulldown', 'Fixed Pulldown', 'back', LF],
    ['cybex-hip-abduction', 'Hip Abduction', 'legs', 'Cybex Classic'],
    ['cybex-hip-adduction', 'Hip Adduction', 'legs', 'Cybex Classic'],
    ['hs-mts-iso-biceps-curl', 'Iso-Lateral Biceps Curl', 'arms', `${HS} MTS`],
    ['hs-mts-iso-decline-press', 'Iso-Lateral Decline Press', 'chest', `${HS} MTS`],
    ['hs-mts-iso-front-pulldown', 'Iso-Lateral Front Pulldown', 'back', `${HS} MTS`],
    ['hs-mts-iso-high-row', 'Iso-Lateral High Row', 'back', `${HS} MTS`],
    ['hs-mts-iso-incline-press', 'Iso-Lateral Incline Press', 'chest', `${HS} MTS`],
    ['hs-mts-iso-shoulder-press', 'Iso-Lateral Shoulder Press', 'shoulders', `${HS} MTS`],
    ['hs-mts-iso-triceps-extension', 'Iso-Lateral Triceps Extension', 'arms', `${HS} MTS`],
    ['lf-lat-pulldown', 'Lat Pulldown', 'back', LF],
    ['lf-leg-curl', 'Leg Curl', 'legs', LF],
    ['lf-leg-extension', 'Leg Extension', 'legs', LF],
    ['lf-pec-fly', 'Pec Fly', 'chest', LF],
    ['lf-rear-delt', 'Rear Delt', 'shoulders', LF],
    ['usp-pullover', 'Pullover', 'back', 'USP Classic'],
    ['lf-seated-leg-curl', 'Seated Leg Curl', 'legs', LF],
    ['lf-seated-leg-press', 'Seated Leg Press', 'legs', LF],
    ['lf-seated-row', 'Seated Row', 'back', LF],
    ['lf-triceps-extension', 'Triceps Extension', 'arms', LF],
  ]),
  // Plate-loaded machines.
  ...group('plate', [
    ['usp-biceps-curl', 'Biceps Curl', 'arms', USP],
    ['usp-chest-press', 'Chest Press', 'chest', USP],
    ['nautilus-hack-squat', 'Hack Squat', 'legs', 'Nautilus'],
    ['usp-incline-chest-press', 'Incline Chest Press', 'chest', USP],
    ['hs-iso-bench-press', 'Iso-Lateral Bench Press', 'chest', HS],
    ['hs-iso-incline-press', 'Iso-Lateral Incline Press', 'chest', HS],
    ['hs-iso-leg-press', 'Iso-Lateral Leg Press', 'legs', HS],
    ['hs-iso-low-row', 'Iso-Lateral Low Row', 'back', HS],
    ['hs-iso-row', 'Iso-Lateral Row', 'back', HS],
    ['hs-iso-shoulder-press', 'Iso-Lateral Shoulder Press', 'shoulders', HS],
    ['hs-iso-super-incline-press', 'Iso-Lateral Super Incline Press', 'shoulders', HS],
    ['hs-iso-wide-chest', 'Iso-Lateral Wide Chest', 'chest', HS],
    ['hs-iso-wide-pulldown', 'Iso-Lateral Wide Pulldown', 'back', HS],
    ['usp-lat-pulldown', 'Lat Pulldown', 'back', USP],
    ['hs-linear-hack-squat', 'Linear Hack Squat', 'legs', HS],
    ['hs-linear-leg-press', 'Linear Leg Press', 'legs', HS],
    ['usp-low-row', 'Low Row', 'back', USP],
    ['hs-pullover', 'Pullover', 'back', HS],
    ['gymboxx-seated-abduction', 'Seated Abduction', 'legs', 'Gymboxx'],
    ['hs-seated-biceps', 'Seated Biceps', 'arms', HS],
    ['hs-seated-dip', 'Seated Dip', 'chest', HS],
    ['usp-seated-dip', 'Seated Dip', 'chest', USP],
    ['usp-shoulder-press', 'Shoulder Press', 'shoulders', USP],
    ['usp-squat-press', 'Squat Press', 'legs', USP],
    ['booty-builder-hip-thrust', 'Standing Hip Thrust', 'legs', 'BootyBuilder'],
    ['usp-t-bar-row', 'T-Bar Row', 'back', USP],
    ['leg-press-calf-raise', 'Mollets à la presse', 'legs', `${HS} Linear Leg Press`],
    ['gymleco-viking-press', 'Viking Press', 'shoulders', 'Gymleco'],
  ]),
  ...group('smith', [
    ['smith-squat', 'Squat à la Smith', 'legs', 'Smith machine'],
    ['smith-bench-press', 'Développé couché à la Smith', 'chest', 'Smith machine'],
    ['smith-incline-press', 'Développé incliné à la Smith', 'chest', 'Smith machine'],
    ['smith-lunge', 'Fentes à la Smith', 'legs', 'Smith machine'],
    ['smith-calf-raise', 'Mollets debout à la Smith', 'legs', 'Smith machine'],
  ]),
  ...group('cable', [
    ['cable-lat-pulldown', 'Tirage vertical à la poulie', 'back', 'Cybex Jungle Gym'],
    ['cable-seated-row', 'Rowing à la poulie basse', 'back', 'Cybex Jungle Gym'],
    ['cable-triceps-pushdown', 'Extension triceps à la poulie', 'arms', 'Cybex Jungle Gym'],
    ['cable-crossover', 'Écarté à la poulie', 'chest', 'Cybex Jungle Gym'],
    ['cable-face-pull', 'Face pull', 'shoulders', 'Cybex Jungle Gym'],
    ['cable-biceps-curl', 'Curl biceps à la poulie', 'arms', 'Cybex Jungle Gym'],
    ['cable-hammer-curl', 'Curl marteau à la poulie', 'arms', 'Cybex Jungle Gym'],
    ['cable-overhead-triceps', 'Extension triceps au-dessus de la tête à la poulie', 'arms', 'Cybex Jungle Gym'],
    ['cable-lateral-raise', 'Élévations latérales à la poulie', 'shoulders', 'Cybex Jungle Gym'],
    ['cable-crunch', 'Crunch à la poulie', 'core', 'Cybex Jungle Gym'],
  ]),
  ...group('barbell', [
    ['barbell-bench-press', 'Développé couché', 'chest', 'Banc olympique Cybex'],
    ['barbell-incline-bench-press', 'Développé incliné', 'chest', 'Banc incliné olympique Cybex'],
    ['barbell-squat', 'Squat', 'legs', 'Half rack USP'],
    ['barbell-overhead-press', 'Développé militaire', 'shoulders', 'Half rack USP'],
    ['barbell-romanian-deadlift', 'Soulevé de terre roumain', 'legs'],
    ['barbell-row', 'Rowing barre', 'back'],
    ['ez-bar-curl', 'Curl barre EZ', 'arms', 'Barres EZ fixes 10 – 30 kg'],
    ['ez-bar-skull-crusher', 'Barre au front', 'arms', 'Barres EZ fixes 10 – 30 kg'],
  ]),
  ...group('dumbbell', [
    ['dumbbell-bench-press', 'Développé couché haltères', 'chest', 'Haltères 2 – 60 kg'],
    ['dumbbell-incline-press', 'Développé incliné haltères', 'chest', 'Haltères 2 – 60 kg'],
    ['dumbbell-fly', 'Écarté haltères', 'chest', 'Haltères 2 – 60 kg'],
    ['dumbbell-shoulder-press', 'Développé épaules haltères', 'shoulders', 'Haltères 2 – 60 kg'],
    ['dumbbell-lateral-raise', 'Élévations latérales', 'shoulders', 'Haltères 2 – 60 kg'],
    ['dumbbell-row', 'Rowing haltère', 'back', 'Haltères 2 – 60 kg'],
    ['dumbbell-curl', 'Curl haltères', 'arms', 'Haltères 2 – 60 kg'],
    ['dumbbell-hammer-curl', 'Curl marteau', 'arms', 'Haltères 2 – 60 kg'],
    ['dumbbell-incline-curl', 'Curl incliné haltères', 'arms', 'Haltères 2 – 60 kg'],
    ['dumbbell-overhead-triceps', 'Extension triceps haltère', 'arms', 'Haltères 2 – 60 kg'],
    ['dumbbell-lunge', 'Fentes haltères', 'legs', 'Haltères 2 – 60 kg'],
    ['dumbbell-romanian-deadlift', 'Soulevé de terre roumain haltères', 'legs', 'Haltères 2 – 60 kg'],
  ]),
  ...group('bodyweight', [
    ['pull-up', 'Tractions', 'back'],
    ['push-up', 'Pompes', 'chest'],
    ['hanging-leg-raise', 'Relevés de jambes suspendu', 'core'],
    ['crunch', 'Crunch au sol', 'core'],
  ]),
];

const BY_ID = new Map(CATALOG.map(exercise => [exercise.id, exercise]));

export function findExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}
