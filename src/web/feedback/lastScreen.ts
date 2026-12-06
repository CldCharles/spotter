import { useEffect } from 'react';
import { useLocation } from 'react-router';

// The screen a report is about: the last one visited before the account or report pages.
// A plain variable is enough: nothing redraws when it changes, it is only read on sending.

const NOT_A_SUBJECT = ['/compte', '/signaler', '/revue', '/confidentialite'];
let last = '/';

/** Called once by the app frame: remembers each screen visited. */
export function useTrackScreen() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!NOT_A_SUBJECT.includes(pathname)) last = pathname.slice(0, 100); // the server's limit
  }, [pathname]);
}

export const lastScreen = () => last;
