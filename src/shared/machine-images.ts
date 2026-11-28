// Machine photos, displayed straight from Gymbox's servers (gymboxx.com/machine).
// The app only links to them: no copy is stored in this repository or on our server. If an
// address stops working, the app simply shows the exercise without a photo.

const GYMBOX = 'https://gymboxx-images-prod.supp.fitness';
const CDN = 'https://d3cx1yvwneq689.cloudfront.net';

/** Origins allowed for images by the Content Security Policy. */
export const MACHINE_IMAGE_ORIGINS = [GYMBOX, CDN];

const gymbox = (file: string) => `${GYMBOX}/machine/${file}`;
const cdn = (file: string) => `${CDN}/machine/${file}`;

const SMITH = gymbox('Hammer-Strength_Racks_Smith-Machine.png');
const JUNGLE_GYM = cdn('1794466675530-0-none_Image.png-OCWya');
const HALF_RACK = cdn('USP_FREE_WEIGHTS_Half-Rack-T4hM6');
const EZ_BARS = gymbox('USP_FREE-WEIGHT_Fixed-Ez-Curl-Barbell-10kg-30kg.png');
const DUMBBELLS = gymbox('USP_FREE-WEIGHT_Dumbbell-2kg-20kg.png');
const PEC_FLY = gymbox('Life-Fitness_Pin_Pro2-Series_Pec-Fly-_-Rear-Delt.png');

const IMAGES: Record<string, string> = {
  // Selectorised machines
  'hs-mts-abdominal-crunch': gymbox('Hammer-Strength_Pin_MTS_Abdominal-Crunch.png'),
  'lf-biceps-curl': gymbox('Life-Fitness_Pin_Pro2-Series_Biceps-Curl.png'),
  'lf-chest-press': gymbox('Life-Fitness_Pin_Pro2-Series_Chest-Press.png'),
  'lf-fixed-pulldown': gymbox('Life-Fitness_Pin_Pro2-Series_Fixed-Pulldown.png'),
  'cybex-hip-abduction': cdn('Cybex_PIN_Classic_Hip-Abduction-XfvXT'),
  'cybex-hip-adduction': cdn('Cybex_PIN_Classic_Hip-Adduction-lhhhC'),
  'hs-mts-iso-biceps-curl': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Biceps-Curl.png'),
  'hs-mts-iso-decline-press': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Decline-Press.png'),
  'hs-mts-iso-front-pulldown': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Front-Pulldown.png'),
  'hs-mts-iso-high-row': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-High-Row.png'),
  'hs-mts-iso-incline-press': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Incline-Press.png'),
  'hs-mts-iso-shoulder-press': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Shoulder-Press.png'),
  'hs-mts-iso-triceps-extension': gymbox('Hammer-Strength_Pin_MTS_Iso-Lateral-Triceps-Extension.png'),
  'lf-lat-pulldown': gymbox('Life-Fitness_Pin_Pro2-Series_Lat-Pulldown.png'),
  'lf-leg-curl': gymbox('Life-Fitness_Pin_Pro2-Series_Leg-Curl.png'),
  'lf-leg-extension': gymbox('Life-Fitness_Pin_Pro2-Series_Leg-Extension.png'),
  'lf-pec-fly': PEC_FLY,
  'lf-rear-delt': PEC_FLY,
  'usp-pullover': cdn('usp_PIN_Classic_Pullover-knNmP'),
  'lf-seated-leg-curl': gymbox('Life-Fitness_Pin_Pro2-Series_Seated-Leg-Curl.png'),
  'lf-seated-leg-press': gymbox('Life-Fitness_Pin_Pro2-Series_Seated-Leg-Press.png'),
  'lf-seated-row': gymbox('Life-Fitness_Pin_Pro2-Series_Seated-Row.png'),
  'lf-triceps-extension': gymbox('Life-Fitness_Pin_Pro2-Series_Triceps-Extension.png'),

  // Plate-loaded machines
  'usp-biceps-curl': gymbox('USP_Plate-Loaded_Leverage_Bicep+Curl.png'),
  'usp-chest-press': gymbox('USP_Plate-Loaded_Leverage_Chest+Press.png'),
  'nautilus-hack-squat': gymbox('Nautilus_Plate-Loaded_Hack-Squat.png'),
  'usp-incline-chest-press': gymbox('USP_Plate-Loaded_Leverage_Incline-Chest-Press.png'),
  'hs-iso-bench-press': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Bench-Press.png'),
  'hs-iso-incline-press': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Incline-Press.png'),
  'hs-iso-leg-press': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Leg-Press.png'),
  'hs-iso-low-row': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Low-Row.png'),
  'hs-iso-row': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Row.png'),
  'hs-iso-shoulder-press': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Shoulder-Press.png'),
  'hs-iso-super-incline-press': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Super-Incline-Press.png'),
  'hs-iso-wide-chest': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Wide-Chest.png'),
  'hs-iso-wide-pulldown': gymbox('Hammer-Strength_Plate-Loaded_Iso-Lateral-Wide-Pulldown.png'),
  'usp-lat-pulldown': gymbox('USP_Plate-Loaded_Leverage_Lat-Pulldown.png'),
  'hs-linear-hack-squat': gymbox('Hammer-Strength_Plate-Loaded_Linear-Hack-Squat.png'),
  'hs-linear-leg-press': gymbox('Hammer-Strength_Plate-Loaded_Linear-Leg-Press.png'),
  'usp-low-row': gymbox('USP_Plate-Loaded_Leverage_Low-Row.png'),
  'hs-pullover': gymbox('Hammer-Strength_Plate-Loaded_Pullover.png'),
  'gymboxx-seated-abduction': gymbox('Gymboxx_Plate-Loaded_Seated-Abduction.png'),
  'hs-seated-biceps': gymbox('Hammer-Strength_Plate-Loaded_Seated-Biceps.png'),
  'hs-seated-dip': gymbox('Hammer-Strength_Plate-Loaded_Seated-Dip.png'),
  'usp-seated-dip': cdn('USP_PLATE_LOADED_Leverage_Seated-Dip-yHftb'),
  'usp-shoulder-press': gymbox('USP_Plate-Loaded_Leverage_Shoulder+Press.png'),
  'usp-squat-press': cdn('USP_PLATE_LOADED_Leverage_Squat-Press-lvM0N'),
  'booty-builder-hip-thrust': gymbox('BootyBuilder_Plate-Loaded_Standing-Hip-Thrust.png'),
  'usp-t-bar-row': gymbox('USP_PLATE_LOADED_Leverage_T-Bar-Row-5jCxt'),
  'gymleco-viking-press': gymbox('Gymleco_PLATE_LOADED_Viking-Press-awaIP'),
  'leg-press-calf-raise': gymbox('Hammer-Strength_Plate-Loaded_Linear-Leg-Press.png'),

  // Equipment used for several movements
  'smith-squat': SMITH,
  'smith-bench-press': SMITH,
  'smith-incline-press': SMITH,
  'smith-lunge': SMITH,
  'smith-calf-raise': SMITH,
  'cable-lat-pulldown': JUNGLE_GYM,
  'cable-seated-row': JUNGLE_GYM,
  'cable-triceps-pushdown': JUNGLE_GYM,
  'cable-crossover': JUNGLE_GYM,
  'cable-face-pull': JUNGLE_GYM,
  'cable-biceps-curl': JUNGLE_GYM,
  'cable-hammer-curl': JUNGLE_GYM,
  'cable-overhead-triceps': JUNGLE_GYM,
  'cable-lateral-raise': JUNGLE_GYM,
  'cable-crunch': JUNGLE_GYM,
  'barbell-bench-press': gymbox('Cybex_Benches_16000-SERIES_OLYMPIC-FLAT-BENCH.png'),
  'barbell-incline-bench-press': gymbox('Cybex_Benches_Olympic-Incline-Bench-Press.png'),
  'barbell-squat': HALF_RACK,
  'barbell-overhead-press': HALF_RACK,
  'ez-bar-curl': EZ_BARS,
  'ez-bar-skull-crusher': EZ_BARS,
  'dumbbell-bench-press': DUMBBELLS,
  'dumbbell-incline-press': DUMBBELLS,
  'dumbbell-fly': DUMBBELLS,
  'dumbbell-shoulder-press': DUMBBELLS,
  'dumbbell-lateral-raise': DUMBBELLS,
  'dumbbell-row': DUMBBELLS,
  'dumbbell-curl': DUMBBELLS,
  'dumbbell-hammer-curl': DUMBBELLS,
  'dumbbell-incline-curl': DUMBBELLS,
  'dumbbell-overhead-triceps': DUMBBELLS,
  'dumbbell-lunge': DUMBBELLS,
  'dumbbell-romanian-deadlift': DUMBBELLS,
};

export function machineImage(exerciseId: string): string | undefined {
  return IMAGES[exerciseId];
}
