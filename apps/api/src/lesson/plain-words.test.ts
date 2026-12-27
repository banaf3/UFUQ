import { describe, expect, it } from 'vitest';

import {
  belowWords,
  besideWords,
  betweenPoints,
  heightWords,
  horizonPlace,
  relativeSide,
  searchHint,
  slantWords,
  turnGuide,
  turnHint,
} from './plain-words.js';

describe('directions and heights in words', () => {
  it('says on which side of north a star comes up and goes down', () => {
    expect(horizonPlace(40)).toBe('in the north-east');
    expect(horizonPlace(15)).toBe('a little east of north');
    expect(horizonPlace(345)).toBe('a little west of north');
  });

  it('says how stars climb and sink at each latitude', () => {
    expect(slantWords(3.5, 'up')).toBe('almost straight up');
    expect(slantWords(15.4, 'down')).toBe('leaning a little to the right');
    expect(slantWords(41, 'up')).toBe('at a slant, to the right');
  });

  it('says where east and west are from the point below a low star', () => {
    expect(belowWords(90.9, 'east')).toBe('The point straight below the row is east.');
    expect(belowWords(95, 'east')).toBe(
      'East is a little to the left of the point straight below the row.',
    );
    expect(belowWords(262, 'west')).toBe(
      'West is a little to the right of the point straight below the row.',
    );
  });

  it('gives a height as a share of the sky, never by hand or in degrees', () => {
    expect(heightWords(1)).toBe('almost on the horizon');
    expect(heightWords(3.5)).toBe('low, just above the horizon');
    expect(heightWords(15)).toBe('about a sixth of the way up the sky');
    expect(heightWords(30)).toBe('about a third of the way up the sky');
    expect(heightWords(45)).toBe('about halfway up the sky');
    expect(heightWords(87)).toBe('almost straight over your head');
    for (let height = 0; height <= 90; height += 0.5)
      expect(heightWords(height)).not.toMatch(/\d|degree|fist|finger|hand/);
  });

  it('names a bearing by halving the compass', () => {
    expect(betweenPoints(292.1)).toBe('halfway between west and north-west');
    expect(betweenPoints(1)).toBe('almost exactly north');
    expect(betweenPoints(359)).toBe('almost exactly north');
    expect(betweenPoints(55)).toBe('between north-east and east, closer to north-east');
  });

  it('leads to any Qibla from True North by arms and halves, without a number', () => {
    const pekan = turnGuide(292.1, 'Pekan');
    expect(pekan.sides).toMatch(
      /^In Pekan, face north and stretch out your left arm\. It points west/,
    );
    expect(pekan.halving).toContain('the middle is north-west');
    expect(pekan.check).toContain('to the right of west');
    for (let bearing = 0; bearing < 360; bearing += 1) {
      const guide = turnGuide(bearing, 'Pekan');
      // The Qibla depends on the city, so every step about it names the city.
      expect(guide.sides).toContain('In Pekan');
      expect(guide.halving).toMatch(/[Ii]n Pekan/);
      const [a, b] = guide.sideAzimuths;
      const between = [a, b].map((side) => Math.abs(((bearing - side + 540) % 360) - 180));
      expect(Math.max(...between), `${bearing}`).toBeLessThanOrEqual(90);
      expect(`${guide.sides} ${guide.halving} ${guide.check}`).not.toMatch(
        /\d|degree|undefined|fist|finger/,
      );
    }
  });

  it('says where things are for the person looking', () => {
    expect(relativeSide(292, 0)).toBe('on your right');
    expect(relativeSide(245, 0)).toBe('behind your right shoulder');
    expect(besideWords(-9, 2, 'the row')).toBe('to the left of the row');
    expect(besideWords(1, 9, 'the row')).toBe('above the row');
    expect(searchHint(50, -10)).toBe('Look well to the right and lower.');
    expect(searchHint(1, 1)).toBe('You are very close.');
    expect(turnHint(10, 0)).toBe('Turn a little more to your left.');
    expect(turnHint(350, 60)).toBe('Keep turning to your right.');
    expect(turnHint(0, 180)).toBe('It is behind you.');
  });
});
