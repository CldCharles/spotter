// Exercise catalog, in two families:
//
// - Generic exercises, available in any gym (barbell, dumbbells, cable, common machines,
//   bodyweight). Each one lists its name in the Strong app, so a Strong export is recognised.
// - Machines of a given gym, here Gymbox Sinchon 1 (서울 서대문구 연세로 36), from Gymbox's public
//   equipment search (gymboxx.com/machine, November 2026): names and brands only.
//
// Every exercise has a movement pattern: two exercises with the same pattern work the same
// muscles in the same way, so one can replace the other (the "alternative exercise" feature).
// Ids are stored in programs and workouts: never change or reuse one.

export const MUSCLES = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ['stack', 'plate', 'smith', 'cable', 'barbell', 'dumbbell', 'bodyweight', 'other'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const PATTERNS = [
  'horizontal-push', 'incline-push', 'vertical-push', 'dip', 'chest-fly',
  'horizontal-pull', 'vertical-pull', 'pullover', 'shrug',
  'lateral-raise', 'front-raise', 'rear-delt', 'upright-row',
  'biceps', 'triceps',
  'squat', 'hinge', 'lunge', 'knee-extension', 'knee-flexion', 'hip-abduction', 'hip-adduction', 'glute', 'calf',
  'core-flexion', 'core-other',
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const GYMS = { 'gymbox-sinchon-1': 'Gymbox Sinchon 1' } as const;
export type GymId = keyof typeof GYMS;

export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  pattern: Pattern;
  /** Set for a machine of one gym only; generic exercises exist everywhere. */
  gym?: GymId;
  /** Brand and line, to find the machine on the gym floor. */
  machine?: string;
  /** Names of this exercise in the Strong app (for importing a Strong export). */
  strong?: readonly string[];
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
  other: 2.5,
};

type Row = [id: string, name: string, muscle: Muscle, pattern: Pattern, extra?: string | readonly string[]];

/** Machines of one gym: `extra` is the brand and line. */
function machines(gym: GymId, equipment: Equipment, rows: Row[]): Exercise[] {
  return rows.map(([id, name, muscle, pattern, machine]) => ({ id, name, muscle, equipment, pattern, gym, ...(typeof machine === 'string' ? { machine } : {}) }));
}

/** Generic exercises: `extra` is their names in Strong. */
function generic(equipment: Equipment, rows: Row[]): Exercise[] {
  return rows.map(([id, name, muscle, pattern, strong]) => ({ id, name, muscle, equipment, pattern, ...(Array.isArray(strong) ? { strong } : {}) }));
}

const SINCHON = 'gymbox-sinchon-1';
const HS = 'Hammer Strength';
const LF = 'Life Fitness Pro2';
const USP = 'USP Leverage';

export const CATALOG: readonly Exercise[] = [
  // ——— Gymbox Sinchon 1: selectorised machines (pin in the weight stack) ———
  ...machines(SINCHON, 'stack', [
    ['hs-mts-abdominal-crunch', 'Abdominal Crunch', 'core', 'core-flexion', `${HS} MTS`],
    ['lf-biceps-curl', 'Biceps Curl', 'arms', 'biceps', LF],
    ['lf-chest-press', 'Chest Press', 'chest', 'horizontal-push', LF],
    ['lf-fixed-pulldown', 'Fixed Pulldown', 'back', 'vertical-pull', LF],
    ['cybex-hip-abduction', 'Hip Abduction', 'legs', 'hip-abduction', 'Cybex Classic'],
    ['cybex-hip-adduction', 'Hip Adduction', 'legs', 'hip-adduction', 'Cybex Classic'],
    ['hs-mts-iso-biceps-curl', 'Iso-Lateral Biceps Curl', 'arms', 'biceps', `${HS} MTS`],
    ['hs-mts-iso-decline-press', 'Iso-Lateral Decline Press', 'chest', 'horizontal-push', `${HS} MTS`],
    ['hs-mts-iso-front-pulldown', 'Iso-Lateral Front Pulldown', 'back', 'vertical-pull', `${HS} MTS`],
    ['hs-mts-iso-high-row', 'Iso-Lateral High Row', 'back', 'horizontal-pull', `${HS} MTS`],
    ['hs-mts-iso-incline-press', 'Iso-Lateral Incline Press', 'chest', 'incline-push', `${HS} MTS`],
    ['hs-mts-iso-shoulder-press', 'Iso-Lateral Shoulder Press', 'shoulders', 'vertical-push', `${HS} MTS`],
    ['hs-mts-iso-triceps-extension', 'Iso-Lateral Triceps Extension', 'arms', 'triceps', `${HS} MTS`],
    ['lf-lat-pulldown', 'Lat Pulldown', 'back', 'vertical-pull', LF],
    ['lf-leg-curl', 'Leg Curl', 'legs', 'knee-flexion', LF],
    ['lf-leg-extension', 'Leg Extension', 'legs', 'knee-extension', LF],
    ['lf-pec-fly', 'Pec Fly', 'chest', 'chest-fly', LF],
    ['lf-rear-delt', 'Rear Delt', 'shoulders', 'rear-delt', LF],
    ['usp-pullover', 'Pullover', 'back', 'pullover', 'USP Classic'],
    ['lf-seated-leg-curl', 'Seated Leg Curl', 'legs', 'knee-flexion', LF],
    ['lf-seated-leg-press', 'Seated Leg Press', 'legs', 'squat', LF],
    ['lf-seated-row', 'Seated Row', 'back', 'horizontal-pull', LF],
    ['lf-triceps-extension', 'Triceps Extension', 'arms', 'triceps', LF],
  ]),
  // ——— Gymbox Sinchon 1: plate-loaded machines ———
  ...machines(SINCHON, 'plate', [
    ['usp-biceps-curl', 'Biceps Curl', 'arms', 'biceps', USP],
    ['usp-chest-press', 'Chest Press', 'chest', 'horizontal-push', USP],
    ['nautilus-hack-squat', 'Hack Squat', 'legs', 'squat', 'Nautilus'],
    ['usp-incline-chest-press', 'Incline Chest Press', 'chest', 'incline-push', USP],
    ['hs-iso-bench-press', 'Iso-Lateral Bench Press', 'chest', 'horizontal-push', HS],
    ['hs-iso-incline-press', 'Iso-Lateral Incline Press', 'chest', 'incline-push', HS],
    ['hs-iso-leg-press', 'Iso-Lateral Leg Press', 'legs', 'squat', HS],
    ['hs-iso-low-row', 'Iso-Lateral Low Row', 'back', 'horizontal-pull', HS],
    ['hs-iso-row', 'Iso-Lateral Row', 'back', 'horizontal-pull', HS],
    ['hs-iso-shoulder-press', 'Iso-Lateral Shoulder Press', 'shoulders', 'vertical-push', HS],
    ['hs-iso-super-incline-press', 'Iso-Lateral Super Incline Press', 'shoulders', 'incline-push', HS],
    ['hs-iso-wide-chest', 'Iso-Lateral Wide Chest', 'chest', 'horizontal-push', HS],
    ['hs-iso-wide-pulldown', 'Iso-Lateral Wide Pulldown', 'back', 'vertical-pull', HS],
    ['usp-lat-pulldown', 'Lat Pulldown', 'back', 'vertical-pull', USP],
    ['hs-linear-hack-squat', 'Linear Hack Squat', 'legs', 'squat', HS],
    ['hs-linear-leg-press', 'Linear Leg Press', 'legs', 'squat', HS],
    ['usp-low-row', 'Low Row', 'back', 'horizontal-pull', USP],
    ['hs-pullover', 'Pullover', 'back', 'pullover', HS],
    ['gymboxx-seated-abduction', 'Seated Abduction', 'legs', 'hip-abduction', 'Gymboxx'],
    ['hs-seated-biceps', 'Seated Biceps', 'arms', 'biceps', HS],
    ['hs-seated-dip', 'Seated Dip', 'chest', 'dip', HS],
    ['usp-seated-dip', 'Seated Dip', 'chest', 'dip', USP],
    ['usp-shoulder-press', 'Shoulder Press', 'shoulders', 'vertical-push', USP],
    ['usp-squat-press', 'Squat Press', 'legs', 'squat', USP],
    ['booty-builder-hip-thrust', 'Standing Hip Thrust', 'legs', 'glute', 'BootyBuilder'],
    ['usp-t-bar-row', 'T-Bar Row', 'back', 'horizontal-pull', USP],
    ['leg-press-calf-raise', 'Mollets à la presse', 'legs', 'calf', `${HS} Linear Leg Press`],
    ['gymleco-viking-press', 'Viking Press', 'shoulders', 'vertical-push', 'Gymleco'],
  ]),

  // ——— Generic: chest ———
  ...generic('barbell', [
    ['barbell-bench-press', 'Développé couché', 'chest', 'horizontal-push', ['Bench Press (Barbell)']],
    ['barbell-incline-bench-press', 'Développé incliné', 'chest', 'incline-push', ['Incline Bench Press (Barbell)']],
    ['g-decline-bench-press', 'Développé décliné', 'chest', 'horizontal-push', ['Decline Bench Press (Barbell)']],
  ]),
  ...generic('smith', [
    ['smith-bench-press', 'Développé couché à la Smith', 'chest', 'horizontal-push', ['Bench Press (Smith Machine)']],
    ['smith-incline-press', 'Développé incliné à la Smith', 'chest', 'incline-push', ['Incline Bench Press (Smith Machine)']],
  ]),
  ...generic('dumbbell', [
    ['dumbbell-bench-press', 'Développé couché haltères', 'chest', 'horizontal-push', ['Bench Press (Dumbbell)']],
    ['dumbbell-incline-press', 'Développé incliné haltères', 'chest', 'incline-push', ['Incline Bench Press (Dumbbell)']],
    ['dumbbell-fly', 'Écarté haltères', 'chest', 'chest-fly', ['Chest Fly (Dumbbell)']],
  ]),
  ...generic('stack', [
    ['g-chest-press-machine', 'Développé à la machine', 'chest', 'horizontal-push', ['Chest Press (Machine)']],
    ['g-incline-chest-press-machine', 'Développé incliné à la machine', 'chest', 'incline-push', ['Incline Chest Press (Machine)']],
    ['g-pec-deck', 'Écarté à la machine (pec deck)', 'chest', 'chest-fly', ['Chest Fly', 'Chest Fly (Machine)', 'Butterfly']],
  ]),
  ...generic('cable', [
    ['cable-crossover', 'Écarté à la poulie', 'chest', 'chest-fly', ['Cable Crossover', 'Chest Fly (Cable)']],
  ]),
  ...generic('bodyweight', [
    ['push-up', 'Pompes', 'chest', 'horizontal-push', ['Push Up']],
    ['g-chest-dip', 'Dips (pectoraux)', 'chest', 'dip', ['Chest Dip']],
  ]),

  // ——— Generic: back ———
  ...generic('barbell', [
    ['barbell-row', 'Rowing barre', 'back', 'horizontal-pull', ['Bent Over Row (Barbell)']],
    ['g-pendlay-row', 'Rowing Pendlay', 'back', 'horizontal-pull', ['Pendlay Row (Barbell)']],
    ['g-deadlift', 'Soulevé de terre', 'back', 'hinge', ['Deadlift (Barbell)']],
    ['g-barbell-shrug', 'Shrug barre', 'back', 'shrug', ['Shrug (Barbell)']],
  ]),
  ...generic('dumbbell', [
    ['dumbbell-row', 'Rowing haltère', 'back', 'horizontal-pull', ['Bent Over One Arm Row (Dumbbell)', 'Dumbbell Row']],
    ['g-dumbbell-pullover', 'Pull-over haltère', 'back', 'pullover', ['Pullover (Dumbbell)']],
    ['g-dumbbell-shrug', 'Shrug haltères', 'back', 'shrug', ['Shrug (Dumbbell)']],
  ]),
  ...generic('cable', [
    ['cable-lat-pulldown', 'Tirage vertical à la poulie', 'back', 'vertical-pull', ['Lat Pulldown (Cable)']],
    ['cable-seated-row', 'Rowing à la poulie basse', 'back', 'horizontal-pull', ['Seated Row (Cable)']],
  ]),
  ...generic('stack', [
    ['g-lat-pulldown-machine', 'Tirage vertical à la machine', 'back', 'vertical-pull', ['Lat Pulldown (Machine)']],
    ['g-seated-row-machine', 'Rowing assis à la machine', 'back', 'horizontal-pull', ['Seated Row (Machine)', 'Iso-Lateral Row (Machine)']],
    ['g-assisted-pull-up', 'Tractions assistées', 'back', 'vertical-pull', ['Chin Up (Assisted)', 'Pull Up (Assisted)']],
  ]),
  ...generic('plate', [
    ['g-t-bar-row', 'Rowing T-bar', 'back', 'horizontal-pull', ['T Bar Row']],
  ]),
  ...generic('bodyweight', [
    ['pull-up', 'Tractions', 'back', 'vertical-pull', ['Pull Up']],
    ['g-wide-pull-up', 'Tractions prise large', 'back', 'vertical-pull', ['Wide Pull Up']],
    ['g-chin-up', 'Tractions supination', 'back', 'vertical-pull', ['Chin Up']],
    ['g-back-extension', 'Extensions lombaires', 'back', 'hinge', ['Back Extension']],
  ]),

  // ——— Generic: shoulders ———
  ...generic('barbell', [
    ['barbell-overhead-press', 'Développé militaire', 'shoulders', 'vertical-push', ['Overhead Press (Barbell)']],
    ['g-barbell-front-raise', 'Élévations frontales barre', 'shoulders', 'front-raise', ['Front Raise (Barbell)']],
    ['g-upright-row', 'Rowing menton', 'shoulders', 'upright-row', ['Upright Row (Barbell)']],
  ]),
  ...generic('dumbbell', [
    ['dumbbell-shoulder-press', 'Développé épaules haltères', 'shoulders', 'vertical-push', ['Shoulder Press (Dumbbell)', 'Overhead Press (Dumbbell)']],
    ['dumbbell-lateral-raise', 'Élévations latérales', 'shoulders', 'lateral-raise', ['Lateral Raise (Dumbbell)']],
    ['g-dumbbell-front-raise', 'Élévations frontales haltères', 'shoulders', 'front-raise', ['Front Raise (Dumbbell)']],
    ['g-dumbbell-rear-delt', 'Oiseau haltères', 'shoulders', 'rear-delt', ['Reverse Fly (Dumbbell)', 'Rear Delt Raise (Dumbbell)']],
  ]),
  ...generic('stack', [
    ['g-shoulder-press-machine', 'Développé épaules à la machine', 'shoulders', 'vertical-push', ['Shoulder Press (Machine)']],
    ['g-lateral-raise-machine', 'Élévations latérales à la machine', 'shoulders', 'lateral-raise', ['Lateral Raise (Machine)']],
    ['g-reverse-fly-machine', 'Oiseau à la machine', 'shoulders', 'rear-delt', ['Reverse Fly (Machine)', 'Rear Delt Fly (Machine)']],
  ]),
  ...generic('cable', [
    ['cable-lateral-raise', 'Élévations latérales à la poulie', 'shoulders', 'lateral-raise', ['Lateral Raise (Cable)']],
    ['cable-face-pull', 'Face pull', 'shoulders', 'rear-delt', ['Face Pull (Cable)', 'Face Pull']],
  ]),
  ...generic('other', [
    ['g-plate-front-raise', 'Élévation frontale avec disque', 'shoulders', 'front-raise', ['Front Raise (Plate)']],
  ]),

  // ——— Generic: arms ———
  ...generic('barbell', [
    ['g-barbell-curl', 'Curl barre', 'arms', 'biceps', ['Bicep Curl (Barbell)']],
    ['ez-bar-curl', 'Curl barre EZ', 'arms', 'biceps', ['EZ Bar Biceps Curl', 'Bicep Curl (EZ Bar)']],
    ['ez-bar-skull-crusher', 'Barre au front', 'arms', 'triceps', ['Skullcrusher (Barbell)', 'Skullcrusher (EZ Bar)']],
    ['g-close-grip-bench', 'Développé couché prise serrée', 'arms', 'triceps', ['Bench Press - Close Grip (Barbell)']],
  ]),
  ...generic('dumbbell', [
    ['dumbbell-curl', 'Curl haltères', 'arms', 'biceps', ['Bicep Curl (Dumbbell)']],
    ['dumbbell-hammer-curl', 'Curl marteau', 'arms', 'biceps', ['Hammer Curl (Dumbbell)']],
    ['dumbbell-incline-curl', 'Curl incliné haltères', 'arms', 'biceps', ['Incline Curl (Dumbbell)']],
    ['dumbbell-overhead-triceps', 'Extension triceps haltère', 'arms', 'triceps', ['Triceps Extension (Dumbbell)', 'Overhead Triceps Extension (Dumbbell)']],
  ]),
  ...generic('stack', [
    ['g-biceps-curl-machine', 'Curl biceps à la machine', 'arms', 'biceps', ['Bicep Curl (Machine)', 'Preacher Curl (Machine)']],
    ['g-triceps-machine', 'Extension triceps à la machine', 'arms', 'triceps', ['Triceps Extension (Machine)']],
  ]),
  ...generic('cable', [
    ['cable-biceps-curl', 'Curl biceps à la poulie', 'arms', 'biceps', ['Bicep Curl (Cable)']],
    ['cable-hammer-curl', 'Curl marteau à la poulie', 'arms', 'biceps', ['Hammer Curl (Cable)']],
    ['cable-triceps-pushdown', 'Extension triceps à la poulie', 'arms', 'triceps', ['Triceps Extension (Cable)', 'Triceps Pushdown (Cable - Straight Bar)', 'Triceps Pushdown']],
    ['cable-overhead-triceps', 'Extension triceps au-dessus de la tête à la poulie', 'arms', 'triceps', ['Overhead Triceps Extension (Cable)']],
  ]),
  ...generic('other', [
    ['g-triceps-extension', 'Extension triceps', 'arms', 'triceps', ['Triceps Extension']],
  ]),
  ...generic('bodyweight', [
    ['g-triceps-dip', 'Dips (triceps)', 'arms', 'dip', ['Triceps Dip']],
  ]),

  // ——— Generic: legs ———
  ...generic('barbell', [
    ['barbell-squat', 'Squat', 'legs', 'squat', ['Squat (Barbell)']],
    ['barbell-romanian-deadlift', 'Soulevé de terre roumain', 'legs', 'hinge', ['Romanian Deadlift (Barbell)']],
    ['g-hip-thrust', 'Hip thrust', 'legs', 'glute', ['Hip Thrust (Barbell)']],
  ]),
  ...generic('smith', [
    ['smith-squat', 'Squat à la Smith', 'legs', 'squat', ['Squat (Smith Machine)']],
    ['smith-lunge', 'Fentes à la Smith', 'legs', 'lunge', ['Lunge (Smith Machine)']],
    ['smith-calf-raise', 'Mollets debout à la Smith', 'legs', 'calf', ['Standing Calf Raise (Smith Machine)']],
  ]),
  ...generic('dumbbell', [
    ['dumbbell-lunge', 'Fentes haltères', 'legs', 'lunge', ['Lunge (Dumbbell)', 'Walking Lunge (Dumbbell)']],
    ['dumbbell-romanian-deadlift', 'Soulevé de terre roumain haltères', 'legs', 'hinge', ['Romanian Deadlift (Dumbbell)']],
    ['g-bulgarian-split-squat', 'Squat bulgare', 'legs', 'lunge', ['Bulgarian Split Squat']],
    ['g-goblet-squat', 'Goblet squat', 'legs', 'squat', ['Goblet Squat (Kettlebell)', 'Goblet Squat (Dumbbell)']],
  ]),
  ...generic('stack', [
    ['g-leg-extension', 'Leg extension', 'legs', 'knee-extension', ['Leg Extension (Machine)']],
    ['g-lying-leg-curl', 'Leg curl allongé', 'legs', 'knee-flexion', ['Lying Leg Curl (Machine)']],
    ['g-seated-leg-curl', 'Leg curl assis', 'legs', 'knee-flexion', ['Seated Leg Curl (Machine)']],
    ['g-hip-abductor', 'Abducteurs à la machine', 'legs', 'hip-abduction', ['Hip Abductor (Machine)']],
    ['g-hip-adductor', 'Adducteurs à la machine', 'legs', 'hip-adduction', ['Hip Adductor (Machine)']],
    ['g-standing-calf-raise', 'Mollets debout à la machine', 'legs', 'calf', ['Standing Calf Raise (Machine)']],
    ['g-seated-calf-raise', 'Mollets assis à la machine', 'legs', 'calf', ['Seated Calf Raise (Machine)']],
  ]),
  ...generic('plate', [
    ['g-leg-press', 'Presse à cuisses', 'legs', 'squat', ['Leg Press']],
    ['g-hack-squat', 'Hack squat', 'legs', 'squat', ['Squat (Machine)', 'Hack Squat']],
  ]),

  // ——— Generic: core ———
  ...generic('stack', [
    ['g-ab-crunch-machine', 'Crunch à la machine', 'core', 'core-flexion', ['Abdominal', 'Crunch (Machine)']],
  ]),
  ...generic('cable', [
    ['cable-crunch', 'Crunch à la poulie', 'core', 'core-flexion', ['Cable Crunch']],
  ]),
  ...generic('bodyweight', [
    ['crunch', 'Crunch au sol', 'core', 'core-flexion', ['Crunch']],
    ['hanging-leg-raise', 'Relevés de jambes suspendu', 'core', 'core-other', ['Hanging Leg Raise']],
  ]),
];

const BY_ID = new Map(CATALOG.map(exercise => [exercise.id, exercise]));

/** A catalog exercise by id (any gym). Custom exercises are looked up by the app, per user. */
export function findExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

/** The catalog a member of this gym chooses from: generic exercises plus the gym's machines. */
export function catalogFor(gym: GymId | null): Exercise[] {
  return CATALOG.filter(exercise => !exercise.gym || exercise.gym === gym);
}

/** Notes shown to Gymbox Sinchon 1 members on generic exercises: which equipment to use there. */
export const SINCHON_NOTES: Readonly<Record<string, string>> = {
  'barbell-bench-press': 'Banc olympique Cybex',
  'barbell-incline-bench-press': 'Banc incliné olympique Cybex',
  'barbell-squat': 'Half rack USP',
  'barbell-overhead-press': 'Half rack USP',
  'ez-bar-curl': 'Barres EZ fixes 10 – 30 kg',
  'ez-bar-skull-crusher': 'Barres EZ fixes 10 – 30 kg',
  'smith-bench-press': 'Smith machine',
  'smith-incline-press': 'Smith machine',
  'smith-squat': 'Smith machine',
  'smith-lunge': 'Smith machine',
  'smith-calf-raise': 'Smith machine',
  ...Object.fromEntries(['cable-crossover', 'cable-lat-pulldown', 'cable-seated-row', 'cable-lateral-raise', 'cable-face-pull',
    'cable-biceps-curl', 'cable-hammer-curl', 'cable-triceps-pushdown', 'cable-overhead-triceps', 'cable-crunch']
    .map(id => [id, 'Cybex Jungle Gym'])),
  ...Object.fromEntries(['dumbbell-bench-press', 'dumbbell-incline-press', 'dumbbell-fly', 'dumbbell-row', 'dumbbell-shoulder-press',
    'dumbbell-lateral-raise', 'dumbbell-curl', 'dumbbell-hammer-curl', 'dumbbell-incline-curl', 'dumbbell-overhead-triceps',
    'dumbbell-lunge', 'dumbbell-romanian-deadlift']
    .map(id => [id, 'Haltères 2 – 60 kg'])),
};
