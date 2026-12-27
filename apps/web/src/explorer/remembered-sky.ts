/** Keeps the learner's sky choice in this browser between visits. */
import type { SkyChoice } from './sky-choice.js';

const KEY = 'ufuq.sky';

/** The remembered choice; the first city and a live sky for a new visitor. */
export function initialSkyChoice(): SkyChoice | null {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(KEY) ?? 'null',
    ) as Partial<SkyChoice> | null;
    if (stored && typeof stored.placeId === 'string')
      return {
        placeId: stored.placeId,
        when: stored.when === 'RANDOM' ? 'RANDOM' : 'LIVE',
        roll: 0,
      };
  } catch {
    // Storage may be unavailable (private mode) or hold something else: start fresh.
  }
  return null;
}

export function rememberSkyChoice({ placeId, when }: SkyChoice): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ placeId, when }));
  } catch {
    // The choice still applies to this page.
  }
}
