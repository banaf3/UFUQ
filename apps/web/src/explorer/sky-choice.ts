/** Which sky the learner chose: a city, and either this moment or a random night. */
import type { NightModeV2, TeachingPlaceV2 } from '@ufuq/contracts';

export interface SkyChoice {
  readonly placeId: string;
  readonly when: NightModeV2;
  /** Counts requests for another random night. */
  readonly roll: number;
}

/** The remembered choice when its city still exists, else the first city, live. */
export function validSkyChoice(
  choice: SkyChoice | null,
  places: readonly TeachingPlaceV2[],
): SkyChoice | null {
  const known = choice && places.some((place) => place.placeId === choice.placeId);
  if (known) return choice;
  return places[0] ? { placeId: places[0].placeId, when: choice?.when ?? 'LIVE', roll: 0 } : null;
}

/** "Sunday 27 December, 19:42" on the clocks of the place. */
export function localTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(at);
}

/** The Earth's turn against the stars (rad per second of clock time), IERS Conventions 2010. */
const EARTH_TURN = 7.292115e-5;

/** How far the sky has turned since it was calculated (rad). */
export const skyTurnSince = (utc: string, now: number): number =>
  ((now - Date.parse(utc)) / 1000) * EARTH_TURN;
