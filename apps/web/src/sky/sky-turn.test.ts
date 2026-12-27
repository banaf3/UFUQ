import { describe, expect, it } from 'vitest';

import type { Vec3 } from './projection.js';
import { advance, applyTurn, poleAxis, startTurn, turnMatrix } from './sky-turn.js';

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

describe('the sky only ever turns one way', () => {
  const turn = (startRadians: number, startKey: string, radiansPerSecond = 0.2) => ({
    axis: poleAxis(3.5),
    radiansPerSecond,
    startKey,
    startRadians,
  });

  it('moves every star that is not at the pole westward, frame after frame', () => {
    const axis = poleAxis(3.5);
    let state = startTurn(turn(0, 'a'));
    // A star high in the south drifts from east to west (its east part falls all the time).
    const star: Vec3 = [0.3, -0.6, Math.sqrt(1 - 0.09 - 0.36)];
    let east = star[0];
    for (let i = 0; i < 100; i += 1) {
      state = advance(state, turn(0, 'a'), 1 / 60);
      const now = applyTurn(turnMatrix(axis, state.elapsed), star)[0];
      expect(now).toBeLessThan(east);
      east = now;
    }
  });

  it('shows another moment at once instead of turning back to it', () => {
    const before = advance(startTurn(turn(0, 'a')), turn(0, 'a'), 5);
    expect(before.elapsed).toBeCloseTo(1, 12);
    const after = advance(before, turn(-0.7, 'b', 0), 1 / 60);
    expect(after).toEqual({ key: 'b', elapsed: -0.7 });
  });

  it('holds still while paused, never runs backwards, and wraps after a whole turn', () => {
    const state = { key: 'a', elapsed: 1 };
    expect(advance(state, turn(0, 'a', 0), 1)).toBe(state);
    expect(advance(state, turn(0, 'a', -1), 1)).toBe(state);
    expect(advance({ key: 'a', elapsed: 6.2 }, turn(0, 'a', 1), 1).elapsed).toBeCloseTo(
      7.2 - 2 * Math.PI,
      12,
    );
  });
});
