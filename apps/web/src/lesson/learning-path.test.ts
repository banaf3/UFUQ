import { describe, expect, it } from 'vitest';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import { nextPhaseId, phaseProgress, ringDash, scenarioForPractice } from './learning-path.js';

const phase = (order: number, ringSkillIds: string[], scenarioIds = ['a', 'b', 'c']) =>
  ({
    phaseId: `phase-${order}`,
    order,
    title: `Phase ${order}`,
    goal: 'Goal',
    ringSkillIds,
    scenarioIds,
  }) as unknown as LearningPhaseV2;

describe('learning-path rings', () => {
  const phases = [phase(2, ['KC-01']), phase(1, ['KC-03']), phase(3, ['KC-01', 'KC-02'])];

  it('fills each ring with the lowest ring skill over the threshold, in phase order', () => {
    const progress = phaseProgress(
      phases,
      [
        { knowledgeComponentId: 'KC-03', masteryProbability: 0.9 },
        { knowledgeComponentId: 'KC-01', masteryProbability: 0.425 },
      ],
      0.85,
    );
    expect(progress.map((p) => p.phase.phaseId)).toEqual(['phase-1', 'phase-2', 'phase-3']);
    expect(progress.map((p) => p.complete)).toEqual([true, false, false]);
    expect(progress[0]?.fill).toBe(1);
    expect(progress[1]?.fill).toBeCloseTo(0.5, 12);
    // KC-02 has no estimate yet: the ring is empty, but the phase has been touched.
    expect(progress[2]).toMatchObject({ mastery: 0, fill: 0, untouched: false });
    expect(nextPhaseId(progress)).toBe('phase-2');
  });

  it('uses the report threshold when none is configured, and ends when all are done', () => {
    const progress = phaseProgress(
      [phase(1, ['KC-03'])],
      [{ knowledgeComponentId: 'KC-03', masteryProbability: 0.86 }],
      null,
    );
    expect(progress[0]?.complete).toBe(true);
    expect(nextPhaseId(progress)).toBeNull();
    expect(phaseProgress([phase(1, ['KC-03'])], [], 0.85)[0]?.untouched).toBe(true);
  });

  it('practises a phase in its scenarios in turn', () => {
    const p = phase(1, ['KC-03']);
    expect([0, 1, 2, 3, 4].map((n) => scenarioForPractice(p, n))).toEqual([
      'a',
      'b',
      'c',
      'a',
      'b',
    ]);
    expect(scenarioForPractice(phase(1, ['KC-03'], []), 0)).toBeNull();
  });

  it('draws the ring arc as a dash of the circumference', () => {
    const half = ringDash(10, 0.5);
    expect(Number(half.dashArray)).toBeCloseTo(2 * Math.PI * 10, 3);
    expect(half.dashOffset).toBeCloseTo(Math.PI * 10, 3);
    expect(ringDash(10, 2).dashOffset).toBe(0);
  });
});
