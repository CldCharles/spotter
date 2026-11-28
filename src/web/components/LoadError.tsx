import { describeError } from '../lib/api';
import { Button } from './Button';
import { Message } from './Message';

/** Why loading failed, with a button to try again (the signal in a gym comes and goes). */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="space-y-2">
      <Message tone="error">{describeError(error)}</Message>
      <Button className="w-full" onClick={onRetry}>Réessayer</Button>
    </div>
  );
}
