import { describe, expect, it } from 'vitest';

import { localTime, skyTurnSince, validSkyChoice } from './sky-choice.js';

const places = [{ placeId: 'pekan' }, { placeId: 'riyadh' }] as unknown as Parameters<
  typeof validSkyChoice
>[1];

describe('the chosen sky', () => {
  it('keeps a known city and falls back to the first one', () => {
    const choice = { placeId: 'riyadh', when: 'RANDOM', roll: 2 } as const;
    expect(validSkyChoice(choice, places)).toBe(choice);
    expect(validSkyChoice(null, places)).toEqual({ placeId: 'pekan', when: 'LIVE', roll: 0 });
    expect(validSkyChoice({ ...choice, placeId: 'gone' }, places)?.placeId).toBe('pekan');
    expect(validSkyChoice(choice, [])).toBeNull();
  });

  it('shows the clock of the place', () => {
    expect(localTime(new Date('2026-12-27T12:00:00Z'), 'Asia/Kuala_Lumpur')).toMatch(/20:00$/);
  });

  it('turns a live sky once in a sidereal day', () => {
    const day = 86_164.0989 * 1000;
    expect(
      skyTurnSince('2026-12-27T00:00:00Z', Date.parse('2026-12-27T00:00:00Z') + day),
    ).toBeCloseTo(2 * Math.PI, 4);
  });
});
