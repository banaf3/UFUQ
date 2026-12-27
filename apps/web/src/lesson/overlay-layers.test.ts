import { describe, expect, it } from 'vitest';

import type { SkyOverlayV2 } from '@ufuq/contracts';

import { altAz, type Vec3 } from '../sky/projection.js';
import { guideTexts, overlayLayers } from './overlay-layers.js';

const DEG = Math.PI / 180;
const stars: Record<string, Vec3> = {
  a: [0, 1, 0],
  b: [Math.sin(10 * DEG), Math.cos(10 * DEG), 0],
  c: [0, Math.cos(30 * DEG), Math.sin(30 * DEG)],
};
const enuOf = (handle: string) => stars[handle];

describe('issued overlays on the lesson sky', () => {
  it('draws figure lines without any name (lines-only support)', () => {
    const layers = overlayLayers([{ kind: 'FIGURE_LINES', segments: [['a', 'b']] }], enuOf);
    expect(layers.lines).toHaveLength(1);
    expect(layers.labels).toEqual([]);
  });

  it('names figures and the guidance target only when names are issued', () => {
    const names: SkyOverlayV2 = {
      kind: 'FIGURE_NAMES',
      figures: [
        {
          memberHandles: ['a', 'b'],
          arabic: 'ذات الكرسي',
          transliteration: 'Dhat al-Kursi',
          child: false,
        },
      ],
      stars: [{ handle: 'c', arabic: 'الجدي', transliteration: 'Al-Jady', guidanceTarget: true }],
    };
    const layers = overlayLayers([names], enuOf);
    expect(layers.labels.map((l) => l.secondary)).toEqual(['Dhat al-Kursi', 'Al-Jady']);
    expect(layers.labels[1]?.font).toMatch(/^700 /); // al-Jady in bold
  });

  it('draws the Qibla turn the short way, west of north, and labels its bearing', () => {
    const qibla = 292.12 * DEG;
    const layers = overlayLayers(
      [
        {
          kind: 'HORIZON_ARC',
          relationshipId: 'guide-north-to-qibla',
          fromAzimuthRadians: 0,
          toAzimuthRadians: qibla,
          label: 'Qibla 292° 07′',
          explanation: 'Turn from True North.',
        },
      ],
      enuOf,
    );
    const azimuths = (layers.lines[0]?.points ?? []).map((p) => altAz(p).azimuth);
    const span = (360 - 292.12) * DEG;
    // Every point lies between the Qibla bearing and north, through north-west.
    for (const azimuth of azimuths) {
      const fromQibla = (((azimuth - qibla) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      expect(fromQibla).toBeLessThanOrEqual(span + 1e-9);
    }
    expect(layers.labels[0]?.secondary).toBe('Qibla 292° 07′');
    expect(guideTexts([{ kind: 'FIGURE_LINES', segments: [] }])).toEqual([]);
  });

  it('times progressive drawing only when asked', () => {
    const timed = overlayLayers([{ kind: 'FIGURE_LINES', segments: [['a', 'b']] }], enuOf, {
      drawFrom: 1000,
      drawMs: 500,
    });
    expect(timed.lines[0]).toMatchObject({ drawFrom: 1000, drawMs: 500 });
    const still = overlayLayers([{ kind: 'FIGURE_LINES', segments: [['a', 'b']] }], enuOf);
    expect(still.lines[0]?.drawFrom).toBeUndefined();
  });

  it('draws GUIDE_RAY along one unbent great circle, clips cleanly at the horizon, and has no ruler marks', () => {
    // Two stars along the northern meridian at 30° and 25° altitude -> extending 5 gaps (25°)
    // reaches 0° altitude exactly; extending 6 gaps clips cleanly at u = 0 without going negative.
    const rayStars: Record<string, Vec3> = {
      p1: [0, Math.cos(30 * DEG), Math.sin(30 * DEG)],
      p2: [0, Math.cos(25 * DEG), Math.sin(25 * DEG)],
    };
    const layers = overlayLayers(
      [
        {
          kind: 'GUIDE_RAY',
          relationshipId: 'guide-banat-to-jady',
          fromHandle: 'p1',
          throughHandle: 'p2',
          extensionRatio: 6,
          layer: 'MODERN_PEDAGOGICAL',
          explanation: 'Straight unbent ray.',
        },
      ],
      (h) => rayStars[h],
    );
    const rayLine = layers.lines[0]!;
    expect(rayLine.points.length).toBeGreaterThan(5);
    // Every point stays on the exact meridian plane (e === 0 -> 0.00° bend) and above/at horizon (u >= 0).
    for (const [e, , u] of rayLine.points) {
      expect(Math.abs(e)).toBeLessThan(1e-9);
      expect(u).toBeGreaterThanOrEqual(-1e-12);
    }
    // Clipped cleanly at horizon: last point has u = 0.
    expect(rayLine.points.at(-1)?.[2]).toBeCloseTo(0, 6);
    // One plain line: nothing is drawn across it (owner request 2026-12-27).
    expect(layers.lines).toHaveLength(1);
    expect(
      guideTexts([
        {
          kind: 'GUIDE_RAY',
          relationshipId: 'guide-banat-to-jady',
          fromHandle: 'p1',
          throughHandle: 'p2',
          extensionRatio: 5,
          layer: 'MODERN_PEDAGOGICAL',
          explanation: 'Straight unbent ray.',
        },
      ]),
    ).toEqual([{ key: 'guide-banat-to-jady', text: 'Straight unbent ray.' }]);
  });

  it('extends two strokes to where they cross, then runs one straight ray through the middle star', () => {
    // On the northern meridian plane: two strokes that meet at altitude 60° on that plane,
    // and the middle star at 50°. Stroke 1 runs down the meridian; stroke 2 comes in from
    // the east toward the same point.
    const at = (altitude: number, azimuth: number): Vec3 => [
      Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
      Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
      Math.sin(altitude * DEG),
    ];
    const w: Record<string, Vec3> = {
      s1a: at(40, 0),
      s1b: at(50, 0),
      s2a: at(60, 40),
      s2b: at(60, 20),
      mid: at(50, 0),
    };
    const layers = overlayLayers(
      [
        {
          kind: 'GUIDE_CONVERGENCE',
          relationshipId: 'guide-kaff-to-jady',
          strokes: [
            ['s1a', 's1b'],
            ['s2a', 's2b'],
          ],
          throughHandle: 'mid',
          extensionRatio: 2,
          layer: 'MODERN_PEDAGOGICAL',
          explanation: 'Extend the strokes until they meet.',
        },
      ],
      (h) => w[h],
    );
    // Two stroke extensions, the crossing ring and the ray.
    expect(layers.lines).toHaveLength(2 + 1 + 1);
    const ray = layers.lines[3]!;
    // The ray starts at the crossing (on the meridian, ahead of both strokes) and stays on the
    // meridian plane through the middle star: one unbent great circle.
    const start = ray.points[0]!;
    expect(Math.abs(start[0])).toBeLessThan(1e-9);
    expect(altAz(start).altitude).toBeGreaterThan(50 * DEG);
    for (const [e] of ray.points) expect(Math.abs(e)).toBeLessThan(1e-9);
    // The crossing to the middle star is one gap; two more gaps continue past it.
    expect(altAz(ray.points.at(-1)!).altitude).toBeLessThan(altAz(w.mid!).altitude);
  });

  it('draws a nightly path that stays put, with its rising, highest and setting marks', () => {
    // A star on the celestial equator seen from the equator: the axis points north.
    const layers = overlayLayers(
      [
        {
          kind: 'DAILY_PATH',
          handle: 'a',
          axisEnu: [0, 1, 0],
          risingAzimuthRadians: Math.PI / 2,
          settingAzimuthRadians: (3 * Math.PI) / 2,
          highestEnu: [0, 0, 1],
        },
      ],
      () => [1, 0, 0],
    );
    const circle = layers.lines[0]!;
    expect(circle.fixed).toBe(true);
    // The whole circle through east, the zenith and west (and below the ground).
    for (const [, n] of circle.points) expect(Math.abs(n)).toBeLessThan(1e-9);
    expect(layers.labels.map((l) => l.text)).toEqual(['Rises here', 'Sets here', 'Highest']);
    expect(layers.labels.every((l) => l.fixed)).toBe(true);
    expect(altAz(layers.labels[0]!.direction).azimuth).toBeCloseTo(Math.PI / 2, 9);
  });

  it('keeps the whole guide ray while the sky turns', () => {
    const at = (altitude: number): Vec3 => [0, -Math.cos(altitude * DEG), Math.sin(altitude * DEG)];
    const rayStars: Record<string, Vec3> = { head: at(20), foot: at(14) };
    const ray: SkyOverlayV2 = {
      kind: 'GUIDE_RAY',
      relationshipId: 'frame-shamarikh-south',
      fromHandle: 'head',
      throughHandle: 'foot',
      extensionRatio: 4.5,
      layer: 'MODERN_PEDAGOGICAL',
      explanation: '',
    };
    const still = overlayLayers([ray], (h) => rayStars[h]);
    const turning = overlayLayers([ray], (h) => rayStars[h], { turning: true });
    // Still: cut at the horizon. Turning: the full 5.5 gaps, below the ground included.
    expect(Math.min(...still.lines[0]!.points.map((p) => p[2]))).toBeGreaterThanOrEqual(0);
    expect(altAz(turning.lines[0]!.points.at(-1)!).altitude / DEG).toBeCloseTo(20 - 6 * 5.5, 6);
    expect(turning.lines[0]!.toHorizon).toBe(true);
  });

  it('marks a backup vertical to follow its star', () => {
    const layers = overlayLayers(
      [
        {
          kind: 'VERTICAL_TO_HORIZON',
          relationshipId: 'frame-nazm-east-west',
          fromHandle: 'c',
          layer: 'MODERN_PEDAGOGICAL',
          explanation: '',
          historicalContext: null,
        },
      ],
      enuOf,
    );
    expect(layers.lines[0]?.vertical).toBe(true);
  });

  it('lights the figure being taught and names it above its highest star', () => {
    const figure = {
      figureId: 'f',
      arabic: 'النظم',
      transliteration: 'Al-Nazm',
      memberHandles: ['low', 'high'],
      child: true,
    };
    const stars: Record<string, Vec3> = {
      low: [0, Math.cos(20 * DEG), Math.sin(20 * DEG)],
      high: [0, Math.cos(40 * DEG), Math.sin(40 * DEG)],
    };
    const overlays = [
      { kind: 'FIGURE_NAMES', figures: [figure], stars: [] },
      { kind: 'FIGURE_HIGHLIGHT', segments: [['low', 'high']], memberHandles: ['high', 'low'] },
    ] as unknown as SkyOverlayV2[];
    const now = overlayLayers(overlays, (h) => stars[h]);
    expect(now.marks.map((m) => m.kind)).toEqual(['DISC', 'DISC']);
    expect(now.lines).toHaveLength(1);
    // The name is placed above the whole figure, also after the sky has turned.
    expect(now.labels[0]).toMatchObject({
      direction: stars.high,
      above: [stars.low, stars.high],
      secondary: 'Al-Nazm',
    });
    // A step later it is no longer lit.
    const later = overlayLayers(overlays, (h) => stars[h], { past: true });
    expect(later.marks).toEqual([]);
    expect(later.lines).toEqual([]);
  });

  it('rings the stars a sentence names, with the word it uses', () => {
    const { marks, labels } = overlayLayers(
      [{ kind: 'STAR_CALLOUT', handle: 'a', text: 'orange star', tone: 'ORANGE' }],
      enuOf,
    );
    expect(marks.map((m) => m.kind)).toEqual(['RING']);
    expect(labels.map((l) => l.text)).toEqual(['orange star']);
  });

  it('marks directions on the horizon without repeating a compass name or the Qibla', () => {
    const { lines, labels } = overlayLayers(
      [
        {
          kind: 'HORIZON_MARKS',
          marks: [
            { azimuthRadians: Math.PI / 4, text: 'north-east', target: false },
            { azimuthRadians: 0.3, text: 'halfway', target: false },
            { azimuthRadians: 1, text: 'Qibla', target: true },
          ],
        },
      ],
      enuOf,
    );
    expect(lines).toHaveLength(2);
    expect(labels.map((l) => l.text)).toEqual(['halfway']);
  });

  it('leaves out guides without an explanation from the side panel', () => {
    expect(
      guideTexts([
        {
          kind: 'VERTICAL_TO_HORIZON',
          relationshipId: 'frame-nazm-east-west',
          fromHandle: 'a',
          layer: 'MODERN_PEDAGOGICAL',
          explanation: '',
          historicalContext: null,
        },
      ]),
    ).toEqual([]);
  });
});
