import { useState, type FormEvent } from 'react';
import { localDateKey } from '../../shared/stats';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Message } from '../components/Message';
import { NumberField } from '../components/NumberField';
import { api, describeError } from '../lib/api';
import { invalidMessage } from '../lib/validate';

/** Empty field → null; otherwise the number typed (comma or dot). */
const optionalNumber = (value: FormDataEntryValue | null) => {
  const text = String(value ?? '').trim().replace(',', '.');
  return text === '' ? null : Number(text);
};

/** New measurement: date and weight required, body fat and waist optional. */
export function MeasurementForm({ onSaved }: { onSaved: () => void }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setError('');
    try {
      await api.saveMeasurement(crypto.randomUUID(), {
        date: String(data.get('date')),
        weightKg: optionalNumber(data.get('weight')) ?? 0,
        bodyFatPercent: optionalNumber(data.get('bodyFat')),
        waistCm: optionalNumber(data.get('waist')),
      });
      form.reset();
      onSaved();
    } catch (failure) {
      setError(`Enregistrement impossible. ${describeError(failure)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Nouvelle mesure">
      <form noValidate onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm text-muted">Date</span>
          <input type="date" name="date" required defaultValue={localDateKey(new Date())} max={localDateKey(new Date())} className="min-h-12 w-full rounded-xl bg-raised px-3 outline-none" />
        </label>
        <NumberField label="Poids (kg)" name="weight" required placeholder="75,0" />
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Masse grasse (%)" name="bodyFat" placeholder="facultatif" />
          <NumberField label="Tour de taille (cm)" name="waist" placeholder="facultatif" />
        </div>
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={saving}>{saving ? 'Enregistrement…' : 'Ajouter'}</Button>
      </form>
    </Card>
  );
}
