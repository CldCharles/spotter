import { describeError } from '../lib/api';
import { Button } from './Button';
import { Message } from './Message';
import { useI18n } from '../i18n/LanguageContext';

/** Why loading failed, with a button to try again (the signal in a gym comes and goes). */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <Message tone="error">{describeError(error)}</Message>
      <Button className="w-full" onClick={onRetry}>{t.common.retry}</Button>
    </div>
  );
}
