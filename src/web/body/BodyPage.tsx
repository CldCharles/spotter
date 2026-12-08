import { Trash2 } from 'lucide-react';
import type { BodyData } from '../../shared/schemas';
import { ageOn, bodyMassIndex } from '../../shared/stats';
import { Card, Tile } from '../components/Card';
import { LineChart } from '../components/LineChart';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { formatLongDate, formatNumber, formatShortDate, formatWeight } from '../lib/format';
import { useResource } from '../lib/useResource';
import { MeasurementForm } from './MeasurementForm';
import { ProfileForm } from './ProfileForm';
import { useI18n } from '../i18n/LanguageContext';

/** "2026-11-28" → local date (not UTC midnight, which would shift the day). */
const parseDay = (day: string) => new Date(`${day}T00:00:00`);

export function BodyPage() {
  const { resource, reload } = useResource(api.body);
  const { t } = useI18n();

  return (
    <>
      <PageHeader title={t.body.title} />
      {resource.status === 'loading' && <Message>{t.common.loading}</Message>}
      {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
      {resource.status === 'ready' && <Body data={resource.data} onChange={reload} />}
    </>
  );
}

function Body({ data, onChange }: { data: BodyData; onChange: () => void }) {
  const { profile, measurements } = data;
  const latest = measurements[0];
  const { t } = useI18n();

  async function remove(id: string) {
    if (!window.confirm(t.body.confirmDelete)) return;
    await api.deleteMeasurement(id).catch(() => undefined);
    onChange();
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Tile label={t.body.weight} value={latest ? formatWeight(latest.weightKg) : '—'} />
        <Tile label={t.body.bmi} value={latest && profile.heightCm ? formatNumber(bodyMassIndex(latest.weightKg, profile.heightCm)) : '—'} />
        <Tile label={t.body.age} value={profile.birthDate ? t.body.years(ageOn(profile.birthDate)) : '—'} />
      </div>

      <MeasurementForm onSaved={onChange} />

      {measurements.length > 1 && (
        <Card title={t.body.weightTrend}>
          <LineChart
            title={t.body.weightChart}
            points={[...measurements].reverse().map(m => ({ label: formatShortDate(parseDay(m.date)), value: m.weightKg }))}
            format={formatWeight}
          />
        </Card>
      )}

      {measurements.length > 0 && (
        <Card title={t.body.history}>
          <ul className="divide-y divide-line">
            {measurements.map(m => (
              <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block">{formatLongDate(parseDay(m.date))}</span>
                  <span className="text-muted">
                    {[m.bodyFatPercent !== null && t.body.bodyFatValue(formatNumber(m.bodyFatPercent)), m.waistCm !== null && t.body.waistValue(formatNumber(m.waistCm))].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{formatWeight(m.weightKg)}</span>
                <button type="button" aria-label={t.body.deleteMeasurement} onClick={() => remove(m.id)} className="-m-2 grid size-11 place-items-center text-muted">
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
