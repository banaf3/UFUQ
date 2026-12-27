import { useSyncExternalStore } from 'react';

/** Below this width the interface is laid out for one hand: sheets from the bottom edge. */
const PHONE = '(max-width: 860px)';

export function usePhone(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => window.matchMedia(PHONE).matches,
  );
}
