import { describe, expect, it } from 'vitest';

import type { ViewState } from './projection.js';
import { steady, steadyPan, viewAngle } from './steady-pan.js';

const DEG = Math.PI / 180;
const view = (azimuth: number, altitude: number, fov = 80): ViewState => ({
  azimuth: azimuth * DEG,
  altitude: altitude * DEG,
  fov: fov * DEG,
  projection: 'STEREOGRAPHIC',
});

describe('the steady pan between two lesson steps', () => {
  it('starts and ends exactly at the two views', () => {
    const [from, to] = [view(10, 20, 90), view(80, 35, 50)];
    const pan = steadyPan(from, to);
    expect(pan.at(0)).toBe(from);
    expect(pan.at(1)).toBe(to);
  });

  it('keeps one speed for the whole middle part, with no slow-fast-slow', () => {
    const steps = Array.from(
      { length: 14 },
      (_, i) => steady(0.15 + (i + 1) * 0.05) - steady(0.15 + i * 0.05),
    );
    for (const step of steps) expect(step).toBeCloseTo(steps[0]!, 10);
    expect(steady(0.5)).toBeCloseTo(0.5, 12);
    for (let t = 0; t < 1; t += 0.01) expect(steady(t + 0.01)).toBeGreaterThan(steady(t));
  });

  it('never zooms out beyond the wider of the two views', () => {
    const pan = steadyPan(view(0, 20, 60), view(95, 20, 60));
    for (let t = 0; t <= 1; t += 0.05) expect(pan.at(t).fov).toBeCloseTo(60 * DEG, 10);
  });

  it('turns the short way over north', () => {
    const middle = steadyPan(view(350, 20), view(10, 20)).at(0.5);
    expect(Math.cos(middle.azimuth)).toBeCloseTo(1, 10);
  });

  it('goes straight across the top of the sky', () => {
    const middle = steadyPan(view(0, 80), view(180, 80)).at(0.5);
    expect(middle.altitude / DEG).toBeCloseTo(90, 3);
  });

  it('takes longer for a longer way, within limits', () => {
    const near = steadyPan(view(0, 20), view(5, 20)).durationMs;
    const far = steadyPan(view(0, 20), view(90, 20)).durationMs;
    expect(near).toBe(450);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThanOrEqual(1900);
    expect(viewAngle(view(0, 0), view(90, 0)) / DEG).toBeCloseTo(90, 10);
  });
});
