import { describe, expect, it } from 'vitest';

import { altAz } from '../sky/projection.js';
import { compassRingLayers, directionLineLayers, qiblaBeamLayers } from './compass-ring.js';

const DEG = Math.PI / 180;

describe('the compass ring on the horizon', () => {
  it('draws only the horizon circle, with no degree marks or numbers', () => {
    const { lines, labels } = compassRingLayers({ headingAzimuth: null, qiblaAzimuth: null });
    expect(lines).toHaveLength(1);
    for (const point of lines[0]!.points) expect(altAz(point).altitude).toBeCloseTo(0, 9);
    expect(labels).toEqual([]);
  });

  it('marks the facing bearing without words, so an assessment gives nothing away', () => {
    const { lines, labels } = compassRingLayers({ headingAzimuth: 1, qiblaAzimuth: null });
    expect(lines).toHaveLength(2);
    expect(altAz(lines[1]!.points[1]!).azimuth).toBeCloseTo(1, 9);
    expect(labels).toEqual([]);
  });

  it('stands four identical lines at the main directions, without letters', () => {
    const lines = directionLineLayers();
    expect(lines.map((l) => Math.round(altAz(l.points[1]!).azimuth / DEG) % 360)).toEqual([
      0, 90, 180, 270,
    ]);
    expect(new Set(lines.map((l) => `${l.color} ${l.width}`)).size).toBe(1);
  });

  it('names the Qibla once when given, and stays put while the sky turns', () => {
    const { lines, labels } = compassRingLayers({
      headingAzimuth: null,
      qiblaAzimuth: 292.12 * DEG,
    });
    expect(labels.map((l) => [l.text, l.secondary])).toEqual([['القبلة', 'Qibla']]);
    expect([...lines, ...labels].every((layer) => layer.fixed)).toBe(true);
  });
});

describe('the green Qibla line', () => {
  it('stands on the horizon at the bearing and fades at both ends', () => {
    const { lines, labels } = qiblaBeamLayers(292.12 * DEG);
    const alpha = (color: string) => Number(/, ([\d.]+)\)$/.exec(color)?.[1]);
    const alphas = lines.map((line) => alpha(line.color));
    expect(alphas[0]).toBeLessThan(0.1);
    expect(alphas.at(-1)).toBeLessThan(0.1);
    expect(Math.max(...alphas)).toBeGreaterThan(0.9);
    for (const line of lines)
      for (const point of line.points) expect(altAz(point).azimuth).toBeCloseTo(292.12 * DEG, 9);
    expect(labels[0]?.secondary).toBe('Qibla');
  });
});
