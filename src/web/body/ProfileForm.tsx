import { useState, type FormEvent } from 'react';
import type { BodyProfile } from '../../shared/schemas';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Message } from '../components/Message';
import { NumberField } from '../components/NumberField';
import { api, describeError } from '../lib/api';

/** Height and birth date: they rarely change, so this form sits at the bottom of the page. */
export function ProfileForm({ profile, onSaved }: { profile: BodyProfile; onSaved: () => void }) {
  const [message, setMessage] = useState<{ tone: 'muted' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const height = String(data.get('height')).trim().replace(',', '.');
    const birthDate = String(data.get('birthDate'));
    try {
      await api.saveProfile({ heightCm: height ? Number(height) : null, birthDate: birthDate || null });
      setMessage({ tone: 'muted', text: 'Profil enregistré.' });
      onSaved();
    } catch (failure) {
      setMessage({ tone: 'error', text: `Enregistrement impossible. ${describeError(failure)}` });
    }
  }

  return (
    <Card title="Profil">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Taille (cm)" name="height" defaultValue={profile.heightCm ?? ''} placeholder="178" />
          <label className="block space-y-1">
            <span className="text-sm text-muted">Date de naissance</span>
            <input type="date" name="birthDate" defaultValue={profile.birthDate ?? ''} className="min-h-12 w-full rounded-xl bg-raised px-3 outline-none" />
          </label>
        </div>
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Button type="submit" className="w-full">Enregistrer le profil</Button>
      </form>
    </Card>
  );
}
