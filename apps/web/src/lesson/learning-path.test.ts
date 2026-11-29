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

  it('takes the worked example from the phase pool', () => {
    const p = phase(1, ['KC-03']);
    expect(p.scenarioIds).toContain(scenarioForPractice(p));
    expect(scenarioForPractice(phase(1, ['KC-03'], []))).toBeNull();
  });

  it('draws the ring arc as a dash of the circumference', () => {
    const half = ringDash(10, 0.5);
    expect(Number(half.dashArray)).toBeCloseTo(2 * Math.PI * 10, 3);
    expect(half.dashOffset).toBeCloseTo(Math.PI * 10, 3);
    expect(ringDash(10, 2).dashOffset).toBe(0);
  });

  it('keeps orientation completion, BKT mastery, sky coverage and unaided capstones distinct', () => {
    const path: LearningPhaseV2[] = [
      {
        phaseId: 'phase-1-turning-sky',
        order: 1,
        title: 'The turning sky',
        goal: 'Orientation',
        phaseKind: 'ORIENTATION',
        ringSkillIds: [],
        scenarioIds: ['s1', 's2'],
      },
      {
        phaseId: 'phase-2-banat-nash',
        order: 2,
        title: 'Banat Nash',
        goal: 'Helper 1',
        phaseKind: 'SKILL',
        ringSkillIds: ['KC-01'],
        scenarioIds: ['s1', 's2', 's3'],
      },
      {
        phaseId: 'phase-6-whole-way',
        order: 6,
        title: 'The whole way',
        goal: 'Capstone',
        phaseKind: 'CAPSTONE',
        capstoneTargetCount: 2,
        ringSkillIds: ['KC-01', 'KC-02', 'KC-03', 'KC-04', 'KC-05'],
        scenarioIds: ['s1', 's2'],
      },
    ];
    const masteredAll = ['KC-01', 'KC-02', 'KC-03', 'KC-04', 'KC-05'].map((id) => ({
      knowledgeComponentId: id,
      masteryProbability: 0.92,
    }));
    // Even with all five BKT skills above 0.85, Phase 1 needs orientation completion and
    // Phase 6 must NOT mark complete before unaided capstone passes across both helpers.
    const beforeCapstone = phaseProgress(path, masteredAll, 0.85, {
      completedPhaseIds: ['phase-1-turning-sky'],
      sessions: [
        {
          lessonId: 'l1',
          locationName: 'Pekan',
          scenarioId: 's1',
          routeId: 'route-phase2-banat',
          startTime: '2026-04-15T14:00:00Z',
          endTime: '2026-04-15T14:05:00Z',
          attempts: 2,
          correct: 2,
          unaided: true,
        },
        {
          lessonId: 'l2',
          locationName: 'Pekan',
          scenarioId: 's2',
          routeId: 'route-banat-to-jady-to-north',
          startTime: '2026-04-15T14:10:00Z',
          endTime: '2026-04-15T14:15:00Z',
          attempts: 4,
          correct: 4,
          unaided: true,
        },
      ],
    });
    expect(beforeCapstone[0]?.complete).toBe(true);
    expect(beforeCapstone[1]?.practisedSkies).toBe(2);
    expect(beforeCapstone[1]?.statusNote).toBe('Practised in 2 of 3 skies');
    expect(beforeCapstone[2]?.complete).toBe(false);
    expect(beforeCapstone[2]?.capstonePassed).toBe(1);
    expect(beforeCapstone[2]?.capstoneRequired).toBe(2);
    expect(beforeCapstone[2]?.statusNote).toContain('1/2 unaided capstones');

    // Passing the second helper family unaided completes Phase 6.
    const afterBothHelpers = phaseProgress(path, masteredAll, 0.85, {
      completedPhaseIds: ['phase-1-turning-sky'],
      sessions: [
        {
          lessonId: 'l2',
          locationName: 'Pekan',
          scenarioId: 's1',
          routeId: 'route-banat-to-jady-to-north',
          startTime: '2026-04-15T14:10:00Z',
          endTime: '2026-04-15T14:15:00Z',
          attempts: 4,
          correct: 4,
          unaided: true,
        },
        {
          lessonId: 'l3',
          locationName: 'Pekan',
          scenarioId: 's2',
          routeId: 'route-kaff-to-jady-to-north',
          startTime: '2025-12-15T12:10:00Z',
          endTime: '2025-12-15T12:15:00Z',
          attempts: 4,
          correct: 4,
          unaided: true,
        },
      ],
    });
    expect(afterBothHelpers[2]?.complete).toBe(true);
    expect(afterBothHelpers[2]?.fill).toBe(1);
  });
});
