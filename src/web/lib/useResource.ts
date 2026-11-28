import { useCallback, useEffect, useState } from 'react';

// Loads data from the API for a screen, with loading and error states and a reload function.
// `load` must be stable (an api.* function, or wrapped in useCallback).

type Resource<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T };

export function useResource<T>(load: () => Promise<T>) {
  const [resource, setResource] = useState<Resource<T>>({ status: 'loading' });

  const reload = useCallback(async () => {
    try {
      setResource({ status: 'ready', data: await load() });
    } catch (error) {
      setResource({ status: 'error', error });
    }
  }, [load]);

  useEffect(() => { void reload(); }, [reload]);

  return { resource, reload };
}
