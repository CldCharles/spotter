import { useState, type FormEvent, type ReactNode } from 'react';
import { Bug, Lightbulb, Send } from 'lucide-react';
import { KIND_LABELS, STATUS_LABELS, type MyTicket, type TicketContext, type TicketKind } from '../../shared/tickets';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api, ApiError, describeError } from '../lib/api';
import { formatDate } from '../lib/format';
import { useResource } from '../lib/useResource';
import { lastScreen } from './lastScreen';

// Report a bug or suggest an idea, and follow what became of earlier ones.
// The technical context is shown before sending: nothing is attached without the user seeing it.

const MIN_LENGTH = 10;
const MAX_LENGTH = 2000;

export function FeedbackPage() {
  const { state } = useAuth();
  const demo = state.status === 'signed-in' && state.demo;
  const { resource, reload } = useResource(api.myTickets);

  return (
    <>
      <PageHeader title="Signaler" subtitle="Un bug, une idée d’amélioration" back="/" />
      <div className="space-y-4">
        {demo ? <Message>Indisponible en mode démo : les signalements demandent un compte.</Message> : <ReportForm onSent={reload} />}
        {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
        {resource.status === 'ready' && resource.data.length > 0 && <MyTickets tickets={resource.data} />}
      </div>
    </>
  );
}

function ReportForm({ onSent }: { onSent: () => void }) {
  const [kind, setKind] = useState<TicketKind>('bug');
  const [text, setText] = useState('');
  // Sending the same report again after a lost answer reuses its id: the server keeps one
  // ticket. A changed report is a new one, with a new id, so the change is not lost.
  const [attempt, setAttempt] = useState<{ id: string; content: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: 'muted' | 'error'; text: string } | null>(null);
  const [context] = useState<TicketContext>(() => ({
    screen: lastScreen(),
    version: __APP_VERSION__,
    device: navigator.userAgent.slice(0, 200),
  }));
  const length = text.trim().length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setMessage(null);
    const content = `${kind}:${text}`;
    const id = attempt?.content === content ? attempt.id : crypto.randomUUID();
    setAttempt({ id, content });
    try {
      await api.sendTicket(id, { kind, text, context });
      setText('');
      setAttempt(null);
      setMessage({ tone: 'muted', text: 'Merci ! C’est envoyé. Tu peux suivre ce qu’il devient ci-dessous.' });
      onSent();
    } catch (failure) {
      setMessage({ tone: 'error', text: explain(failure) });
    }
    setSending(false);
  }

  return (
    <Card title="Nouveau signalement">
      <form noValidate onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
          <KindButton value="bug" current={kind} onChoose={setKind} icon={<Bug size={18} />} />
          <KindButton value="idea" current={kind} onChoose={setKind} icon={<Lightbulb size={18} />} />
        </div>
        <label className="block space-y-1">
          <span className="text-sm text-muted">{kind === 'bug' ? 'Que s’est-il passé ? Qu’attendais-tu ?' : 'Quelle idée ? À quoi te servirait-elle ?'}</span>
          <textarea
            required
            value={text}
            onChange={event => setText(event.target.value)}
            minLength={MIN_LENGTH}
            maxLength={MAX_LENGTH}
            rows={5}
            className="w-full rounded-xl bg-raised p-3 outline-none"
          />
          <span className="block text-right text-xs text-muted tabular-nums">{length} / {MAX_LENGTH}</span>
        </label>
        <div className="rounded-xl bg-raised p-3 text-xs text-muted">
          <p className="mb-1 font-medium">Joint automatiquement</p>
          <p>Écran : {context.screen}</p>
          <p>Version : {context.version}</p>
          <p className="break-words">Appareil : {context.device}</p>
        </div>
        <p className="text-xs text-muted">Ton message est lu par le propriétaire et analysé par Claude (Anthropic) pour être trié.</p>
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={sending || length < MIN_LENGTH}>
          <Send size={18} /> {sending ? 'Envoi…' : 'Envoyer'}
        </Button>
      </form>
    </Card>
  );
}

function KindButton({ value, current, onChoose, icon }: { value: TicketKind; current: TicketKind; onChoose: (kind: TicketKind) => void; icon: ReactNode }) {
  const selected = value === current;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onChoose(value)}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl ${selected ? 'bg-accent text-accent-ink font-semibold' : 'bg-raised text-muted'}`}
    >
      {icon} {KIND_LABELS[value]}
    </button>
  );
}

function MyTickets({ tickets }: { tickets: MyTicket[] }) {
  return (
    <Card title="Mes signalements">
      <ul className="divide-y divide-line">
        {tickets.map(ticket => (
          <li key={ticket.id} className="space-y-1 py-3 text-sm">
            <p className="flex justify-between gap-2 text-muted">
              <span>{KIND_LABELS[ticket.kind]} · {formatDate(ticket.createdAt)}</span>
              <span className={ticket.status === 'done' || ticket.status === 'accepted' || ticket.status === 'building' ? 'font-medium text-accent' : ''}>{STATUS_LABELS[ticket.status]}</span>
            </p>
            <p className="line-clamp-3 whitespace-pre-wrap break-words">{ticket.text}</p>
            {ticket.note && <p className="text-muted">Réponse : {ticket.note}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function explain(failure: unknown) {
  if (failure instanceof ApiError && failure.code === 'TICKET_LIMIT') return 'Tu as déjà envoyé 10 signalements aujourd’hui. Réessaie demain.';
  if (failure instanceof ApiError && failure.code === 'INVALID_INPUT') return `Le texte doit faire entre ${MIN_LENGTH} et ${MAX_LENGTH} caractères.`;
  return `Envoi impossible. ${describeError(failure)}`;
}
