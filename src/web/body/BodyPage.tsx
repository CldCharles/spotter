import { Trash2 } from 'lucide-react';
import type { BodyData } from '../../shared/schemas';
import { ageOn, bodyMassIndex } from '../../shared/stats';
import { Card, Tile } from '../components/Card';
import { LineChart } from '../components/LineChart';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { formatWeight } from '../lib/format';
import { useResource } from '../lib/useResource';
import { MeasurementForm } from './MeasurementForm';
import { ProfileForm } from './ProfileForm';

const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
/** "2026-11-28" → local date (not UTC midnight, which would shift the day). */
const parseDay = (day: string) => new Date(`${day}T00:00:00`);

export function BodyPage() {
  const { resource, reload } = useResource(api.body);

  return (
    <>
      <PageHeader title="Corps" />
      {resource.status === 'loading' && <Message>Chargement…</Message>}
      {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
      {resource.status === 'ready' && <Body data={resource.data} onChange={reload} />}
    </>
  );
}

function Body({ data, onChange }: { data: BodyData; onChange: () => void }) {
  const { profile, measurements } = data;
  const latest = measurements[0];

  async function remove(id: string) {
    if (!window.confirm('Supprimer cette mesure ?')) return;
    await api.deleteMeasurement(id).catch(() => undefined);
    onChange();
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Poids" value={latest ? formatWeight(latest.weightKg) : '—'} />
        <Tile label="IMC" value={latest && profile.heightCm ? bodyMassIndex(latest.weightKg, profile.heightCm).toLocaleString('fr-FR') : '—'} />
        <Tile label="Âge" value={profile.birthDate ? `${ageOn(profile.birthDate)} ans` : '—'} />
      </div>

      <MeasurementForm onSaved={onChange} />

      {measurements.length > 1 && (
        <Card title="Évolution du poids">
          <LineChart
            title="Poids, en kg"
            points={[...measurements].reverse().map(m => ({ label: shortDate.format(parseDay(m.date)), value: m.weightKg }))}
            format={formatWeight}
          />
        </Card>
      )}

      {measurements.length > 0 && (
        <Card title="Historique">
          <ul className="divide-y divide-line">
            {measurements.map(m => (
              <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block">{longDate.format(parseDay(m.date))}</span>
                  <span className="text-muted">
                    {[m.bodyFatPercent !== null && `${m.bodyFatPercent.toLocaleString('fr-FR')} % MG`, m.waistCm !== null && `taille ${m.waistCm.toLocaleString('fr-FR')} cm`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{formatWeight(m.weightKg)}</span>
                <button type="button" aria-label="Supprimer la mesure" onClick={() => remove(m.id)} className="-m-2 grid size-11 place-items-center text-muted">
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ProfileForm profile={profile} onSaved={onChange} />
    </div>
  );
}
