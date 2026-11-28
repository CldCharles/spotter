import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { buttonClass } from '../components/Button';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { countExercises } from '../lib/format';
import { useResource } from '../lib/useResource';
import { loadPrograms } from './loadPrograms';

export function ProgramsPage() {
  const { resource, reload } = useResource(loadPrograms);

  return (
    <>
      <PageHeader
        title="Programmes"
        action={<Link to="/programmes/nouveau" className={buttonClass('primary', 'px-3')} aria-label="Nouveau programme"><Plus size={20} /></Link>}
      />
      {resource.status === 'loading' && <Message>Chargement…</Message>}
      {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
      {resource.status === 'ready' && resource.data.length === 0 && (
        <Message>Aucun programme. Crée ta première séance type avec le bouton +.</Message>
      )}
      {resource.status === 'ready' && (
        <ul className="space-y-2">
          {resource.data.map(program => (
            <li key={program.id}>
              <Link to={`/programmes/${program.id}`} className="block rounded-2xl bg-surface p-4 active:bg-raised">
                <span className="block font-medium">{program.name}</span>
                <span className="text-sm text-muted">{countExercises(program.exercises.length)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
