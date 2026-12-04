import { useMemo, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import { FileUp } from 'lucide-react';
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from '../../shared/catalog';
import { buttonClass, Button } from '../components/Button';
import { Card } from '../components/Card';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { useExercises } from '../exercises/ExercisesContext';
import { api, describeError } from '../lib/api';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '../lib/format';
import { loadPrograms } from '../programs/loadPrograms';
import { guessEquipment, guessMuscle, matchExercise, programsFrom, toWorkoutInputs } from './convert';
import { parseStrongExport, StrongFormatError, workoutId, type StrongExport, type WeightUnit } from './strong';

// Import of a Strong export, in four steps: choose the file, check what will be imported
// (exercise by exercise), import with a progress bar, then a summary.

/** What a Strong exercise becomes: an existing exercise, or a new custom one. */
type Mapping = { exerciseId: string } | { create: { muscle: Muscle; equipment: Equipment } };

type Step =
  | { name: 'choose'; error?: string }
  | { name: 'review'; data: StrongExport; fileName: string }
  | { name: 'importing'; progress: string }
  | { name: 'done'; workouts: number; programs: number }
  | { name: 'failed'; error: string };

const BATCH = 50;

export function ImportPage() {
  const [step, setStep] = useState<Step>({ name: 'choose' });

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const data = parseStrongExport(await file.text());
      if (data.workouts.length === 0) throw new StrongFormatError('Aucune séance de musculation dans ce fichier.');
      setStep({ name: 'review', data, fileName: file.name });
    } catch (error) {
      setStep({ name: 'choose', error: error instanceof StrongFormatError ? error.message : 'Fichier illisible.' });
    }
  }

  return (
    <>
      <PageHeader title="Importer depuis Strong" back="/compte" />
      {step.name === 'choose' && (
        <div className="space-y-4">
          <Card title="1. Exporter depuis Strong">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>Dans Strong : <strong>Profile</strong>, roue dentée, <strong>Data Management</strong>.</li>
              <li><strong>Export Workouts</strong> (ou « Export Data ») : le téléphone propose un fichier .csv.</li>
              <li>Enregistre-le dans Fichiers, puis reviens ici.</li>
            </ol>
          </Card>
          <label className={buttonClass('primary', 'w-full cursor-pointer')}>
            <FileUp size={20} /> Choisir le fichier .csv
            <input type="file" accept=".csv,text/csv" onChange={event => void read(event)} className="sr-only" />
          </label>
          {step.error && <Message tone="error">{step.error}</Message>}
          <p className="text-sm text-muted">Le fichier est lu sur ton téléphone ; seules les séances sont envoyées à Spotter.</p>
        </div>
      )}
      {step.name === 'review' && <Review data={step.data} fileName={step.fileName} onImport={setStep} onCancel={() => setStep({ name: 'choose' })} />}
      {step.name === 'importing' && <Message>{step.progress}</Message>}
      {step.name === 'done' && (
        <div className="space-y-3">
          <Message>{step.workouts} séance{step.workouts > 1 ? 's' : ''} importée{step.workouts > 1 ? 's' : ''}{step.programs > 0 ? `, ${step.programs} programme${step.programs > 1 ? 's' : ''} créé${step.programs > 1 ? 's' : ''}` : ''}.</Message>
          <Link to="/" className={buttonClass('primary', 'w-full')}>Voir le calendrier</Link>
        </div>
      )}
      {step.name === 'failed' && (
        <div className="space-y-3">
          <Message tone="error">{step.error}</Message>
          <p className="text-sm text-muted">Tu peux relancer l’import : les séances déjà importées seront remplacées, pas dupliquées.</p>
          <Button className="w-full" onClick={() => setStep({ name: 'choose' })}>Recommencer</Button>
        </div>
      )}
    </>
  );
}

interface ReviewProps {
  data: StrongExport;
  fileName: string;
  onImport: (step: Step) => void;
  onCancel: () => void;
}

/** Summary of the file and the exercise matching, which the user can adjust before importing. */
function Review({ data, fileName, onImport, onCancel }: ReviewProps) {
  const { choices, custom, saveCustom } = useExercises();
  const names = useMemo(() => [...data.exercises.entries()].sort((a, b) => b[1] - a[1]), [data]);
  const [unit, setUnit] = useState<WeightUnit>(data.unit ?? 'kg');
  const [mappings, setMappings] = useState<Map<string, Mapping>>(() => new Map(names.map(([name]) => {
    const exerciseId = matchExercise(name, custom);
    return [name, exerciseId ? { exerciseId } : { create: { muscle: guessMuscle(name), equipment: guessEquipment(name) } }];
  })));
  const [withPrograms, setWithPrograms] = useState(true);
  const sortedChoices = useMemo(() => [...choices].sort((a, b) => a.name.localeCompare(b.name, 'fr')), [choices]);

  // Programs are previewed with temporary ids: only their names and number matter here.
  const programNames = useMemo(() => programsFrom(toWorkoutInputs(data, unit, new Map(names.map(([name]) => [name, 'preview'])))).map(p => p.name), [data, unit, names]);
  const sets = names.reduce((total, [, count]) => total + count, 0);
  const first = new Date(data.workouts[0]!.startedAt).toLocaleDateString('fr-FR');
  const last = new Date(data.workouts.at(-1)!.startedAt).toLocaleDateString('fr-FR');
  const toCreate = [...mappings.values()].filter(mapping => 'create' in mapping).length;

  const update = (name: string, mapping: Mapping) => setMappings(current => new Map(current).set(name, mapping));

  async function run() {
    try {
      // 1. Exercises to create, then the id of every Strong name.
      const ids = new Map<string, string>();
      for (const [name, mapping] of mappings) {
        if ('exerciseId' in mapping) { ids.set(name, mapping.exerciseId); continue; }
        onImport({ name: 'importing', progress: `Création de l’exercice « ${name} »…` });
        ids.set(name, (await saveCustom({ name: name.slice(0, 60), ...mapping.create, pattern: null })).id);
      }
      // 2. Workouts, in batches; the same file imported twice gives the same ids (no duplicates).
      const converted = toWorkoutInputs(data, unit, ids);
      const withIds = await Promise.all(converted.map(async item => ({ id: await workoutId(item.workout), workout: item.input })));
      let saved = 0;
      for (let start = 0; start < withIds.length; start += BATCH) {
        onImport({ name: 'importing', progress: `Import des séances… ${Math.min(start + BATCH, withIds.length)} / ${withIds.length}` });
        saved += (await api.importWorkouts(withIds.slice(start, start + BATCH))).saved;
      }
      // 3. Programs, except those that already exist (a second import does not duplicate them).
      let programs = 0;
      if (withPrograms) {
        const existing = new Set((await loadPrograms()).map(program => program.name));
        for (const program of programsFrom(converted).filter(p => !existing.has(p.name))) {
          await api.saveProgram(crypto.randomUUID(), program);
          programs += 1;
        }
      }
      onImport({ name: 'done', workouts: saved, programs });
    } catch (error) {
      onImport({ name: 'failed', error: `Import interrompu. ${describeError(error)}` });
    }
  }

  const select = 'min-h-11 w-full rounded-xl bg-raised px-3 text-sm';
  return (
    <div className="space-y-4">
      <Card title={fileName}>
        <p className="text-sm text-muted">
          {data.workouts.length} séances, {sets} séries, du {first} au {last}.
        </p>
        <label className="mt-3 block space-y-1 text-sm">
          <span className="text-muted">Unité des charges{data.unit ? ' (lue dans le fichier)' : ''}</span>
          <select value={unit} onChange={event => setUnit(event.target.value as WeightUnit)} className={select}>
            <option value="kg">kg</option>
            <option value="lbs">lbs (converties en kg)</option>
          </select>
        </label>
      </Card>

      <Card title={`Exercices (${names.length})`}>
        <p className="mb-3 text-sm text-muted">
          {names.length - toCreate} reconnus automatiquement{toCreate > 0 ? `, ${toCreate} à créer comme exercices personnels` : ''}. Tu peux changer chaque correspondance.
        </p>
        <ul className="divide-y divide-line">
          {names.map(([name, count]) => {
            const mapping = mappings.get(name)!;
            return (
              <li key={name} className="space-y-2 py-3">
                <p className="text-sm"><span className="font-medium">{name}</span> <span className="text-muted">· {count} séries</span></p>
                <select
                  aria-label={`Exercice Spotter pour ${name}`}
                  value={'exerciseId' in mapping ? mapping.exerciseId : ''}
                  onChange={event => update(name, event.target.value
                    ? { exerciseId: event.target.value }
                    : { create: { muscle: guessMuscle(name), equipment: guessEquipment(name) } })}
                  className={select}
                >
                  <option value="">➕ Créer « {name.slice(0, 40)} »</option>
                  {sortedChoices.map(exercise => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
                </select>
                {'create' in mapping && (
                  <div className="grid grid-cols-2 gap-2">
                    <select aria-label="Groupe musculaire" value={mapping.create.muscle} onChange={event => update(name, { create: { ...mapping.create, muscle: event.target.value as Muscle } })} className={select}>
                      {MUSCLES.map(value => <option key={value} value={value}>{MUSCLE_LABELS[value]}</option>)}
                    </select>
                    <select aria-label="Matériel" value={mapping.create.equipment} onChange={event => update(name, { create: { ...mapping.create, equipment: event.target.value as Equipment } })} className={select}>
                      {EQUIPMENT.map(value => <option key={value} value={value}>{EQUIPMENT_LABELS[value]}</option>)}
                    </select>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {programNames.length > 0 && (
        <label className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-sm">
          <input type="checkbox" checked={withPrograms} onChange={event => setWithPrograms(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-accent" />
          <span>
            Recréer {programNames.length} programme{programNames.length > 1 ? 's' : ''} à partir de tes séances habituelles :
            <span className="block text-muted">{programNames.join(', ')}</span>
          </span>
        </label>
      )}

      <div className="grid gap-2">
        <Button variant="primary" onClick={() => void run()}>Importer {data.workouts.length} séances</Button>
        <Button variant="ghost" onClick={onCancel}>Choisir un autre fichier</Button>
      </div>
    </div>
  );
}
