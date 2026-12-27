import { describe, expect, it } from 'vitest';

import { validateTeachingPlaces, type TeachingPlaceRecord } from '../src/content/places.js';

const place = (change: Partial<TeachingPlaceRecord> = {}): TeachingPlaceRecord => ({
  placeId: 'test-city',
  name: 'Test City',
  country: 'Testland',
  latitudeDegrees: 20,
  longitudeDegrees: 40,
  timeZone: 'Asia/Riyadh',
  source: { sourceId: 'SYNTHETIC', locator: 'fixture' },
  ...change,
});
const errors = (...places: TeachingPlaceRecord[]) => validateTeachingPlaces({ places });

describe('teaching places', () => {
  it('accepts a sourced city and refuses an empty list or a duplicate', () => {
    expect(errors(place())).toEqual([]);
    expect(errors()).not.toEqual([]);
    expect(errors(place(), place()).join()).toMatch(/Duplicate/);
  });

  it('refuses a city where al-Jady does not rise clear of the horizon', () => {
    expect(errors(place({ latitudeDegrees: -6.2 })).join()).toMatch(/teaching range/);
  });

  it('refuses malformed or uncited records', () => {
    for (const change of [
      { placeId: 'Bad Id' },
      { name: ' ' },
      { longitudeDegrees: 181 },
      { timeZone: 'UTC+8' },
      { source: { sourceId: 'X', locator: '' } },
    ])
      expect(errors(place(change)), JSON.stringify(change)).toHaveLength(1);
  });
});
