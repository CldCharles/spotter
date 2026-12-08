import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Where the back arrow leads, if any. */
  back?: string;
  /** Picture before the title (the avatar on the home page). */
  leading?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, back, leading, action }: PageHeaderProps) {
  const { t } = useI18n();
  return (
    <header className="flex items-center gap-2 pb-4">
      {back && (
        <Link to={back} aria-label={t.common.back} className="-ml-2 grid size-12 place-items-center text-muted">
          <ChevronLeft size={24} />
        </Link>
      )}
      {leading}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
