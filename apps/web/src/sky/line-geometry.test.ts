import { describe, expect, it } from 'vitest';

import { LESSON_COLOURS } from '../lesson/overlay-layers.js';
import { LINE_ATTRIBUTES, LINE_KIND, lineBuffers, parseColour } from './line-geometry.js';
import type { SkyLine } from './sky-types.js';

const line = (more: Partial<SkyLine> = {}): SkyLine => ({
  points: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  color: 'rgba(255, 0, 51, 0.5)',
  width: 2,
  ...more,
});

describe('the line buffer', () => {
  it('reads the colours the lessons use, and refuses others', () => {
    expect(parseColour('rgba(255, 0, 51, 0.5)')).toEqual([1, 0, 0.2, 0.5]);
    expect(parseColour('#fff')).toEqual([1, 1, 1, 1]);
    expect(parseColour('#336699')).toEqual([0.2, 0.4, 0.6, 1]);
    expect(parseColour('rgb(255 0 51 / 0.5)')).toEqual([1, 0, 0.2, 0.5]);
    for (const colour of Object.values(LESSON_COLOURS)) expect(parseColour(colour)).toHaveLength(4);
    expect(() => parseColour('gold')).toThrow();
  });

  it('makes one strip per piece with its two ends and its distance along the line', () => {
    const { attributes, index } = lineBuffers([line()], 6.5);
    expect(index).toHaveLength(12);
    for (const [name, size] of Object.entries(LINE_ATTRIBUTES))
      expect(attributes[name as keyof typeof LINE_ATTRIBUTES]).toHaveLength(8 * size);
    // The second piece runs from the second point to the third, a quarter turn each.
    expect([...attributes.aFrom.slice(12, 15)]).toEqual([0, 1, 0]);
    expect([...attributes.aTo.slice(12, 15)]).toEqual([0, 0, 1]);
    const [from, to, total] = attributes.aAlong.slice(12, 15);
    expect(from).toBeCloseTo(Math.PI / 2, 6);
    expect(to).toBeCloseTo(Math.PI, 6);
    expect(total).toBeCloseTo(Math.PI, 6);
  });

  it('marks fixed, vertical and horizon-bound lines, and leaves out empty ones', () => {
    const kinds = (more: Partial<SkyLine>) => lineBuffers([line(more)], 6.5).attributes.aStyle[3];
    expect(kinds({})).toBe(LINE_KIND.SKY);
    expect(kinds({ fixed: true })).toBe(LINE_KIND.FIXED);
    expect(kinds({ vertical: true })).toBe(LINE_KIND.VERTICAL);
    expect(kinds({ toHorizon: true })).toBe(LINE_KIND.TO_HORIZON);
    expect(lineBuffers([line({ points: [[1, 0, 0]] })], 6.5).index).toHaveLength(0);
  });

  it('says when tracing ends, and hides a line that waits for the camera', () => {
    const tracing = lineBuffers([line({ drawFrom: 1000, drawMs: 900 })], 6.5);
    expect(tracing.epoch).toBe(1000);
    expect(tracing.tracedAt).toBe(1900);
    expect([...tracing.attributes.aTime.slice(0, 2)]).toEqual([0, 900]);
    const waiting = lineBuffers([line({ drawFrom: Infinity, drawMs: 900 })], 6.5);
    expect(waiting.tracedAt).toBe(0);
    expect(waiting.attributes.aTime[0]).toBeGreaterThan(1e8);
    expect(lineBuffers([line()], 6.5).attributes.aTime[0]).toBeLessThan(-1e8);
  });
});
