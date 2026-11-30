import { describe, expect, it } from 'vitest';

import type { Vec3 } from './projection.js';
import { applyTurn, poleAxis, turnMatrix } from './sky-turn.js';
import { withHorizonCrossings } from './sky-types.js';

const close = (a: readonly number[], b: readonly number[]) =>
  a.forEach((value, i) => expect(value).toBeCloseTo(b[i] as number, 9));
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the turning sky (phase 1)', () => {
  it('puts the pole due north at an altitude equal to the latitude', () => {
    close(poleAxis(0), [0, 1, 0]);
    close(poleAxis(90), [0, 0, 1]);
    expect((Math.asin(poleAxis(3.5)[2]) * 180) / Math.PI).toBeCloseTo(3.5, 9);
  });

  it('keeps the pole still and turns every other star about it', () => {
    const axis = poleAxis(21.4);
    const m = turnMatrix(axis, 1.1);
    close(applyTurn(m, axis), axis);
    const star: Vec3 = [0.3, -0.5, 0.81];
    const turned = applyTurn(m, star);
    // Same distance from the pole and the same length: a rotation about the pole.
    expect(dot(turned, axis)).toBeCloseTo(dot(star, axis), 12);
    expect(dot(turned, turned)).toBeCloseTo(dot(star, star), 12);
    close(applyTurn(turnMatrix(axis, 2 * Math.PI), star), star);
  });

  it('makes stars rise in the east and set in the west, at any latitude', () => {
    for (const latitude of [-30, 0, 3.5, 40]) {
      const m = turnMatrix(poleAxis(latitude), 0.05);
      expect(applyTurn(m, [1, 0, 0])[2]).toBeGreaterThan(0);
      expect(applyTurn(m, [-1, 0, 0])[2]).toBeLessThan(0);
    }
  });
});

describe('lines that cross the horizon as the sky turns', () => {
  it('end exactly on the horizon between the last point above and the first below', () => {
    const points: Vec3[] = [
      [0, Math.cos(0.2), Math.sin(0.2)],
      [0, Math.cos(-0.2), Math.sin(-0.2)],
    ];
    const crossed = withHorizonCrossings(points);
    expect(crossed).toHaveLength(3);
    expect(crossed[1]).toEqual([0, 1, 0]);
    // A line wholly above the horizon is returned as it is.
    const above = points.slice(0, 1);
    expect(withHorizonCrossings(above)).toBe(above);
  });
});
