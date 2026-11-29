import { describe, expect, it } from 'vitest';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import { nextPhase, scenarioForPractice } from './learning-path.js';

const phase = (order: number, scenarioIds: string[] = ['s']): LearningPhaseV2 => ({
  phaseId: `phase-${order}`,
  order,
  title: `Phase ${order}`,
  goal: 'goal',
  ringSkillIds: [],
  scenarioIds,
});

describe('learning path navigation', () => {
  // Deliberately out of order: the path order is the phases' order field.
  const phases = [phase(3), phase(1), phase(2)];

  it('offers the first phase when none is current', () => {
    expect(nextPhase(phases, null)?.phaseId).toBe('phase-1');
  });

  it('offers the phase after the current one, in path order', () => {
    expect(nextPhase(phases, 'phase-1')?.phaseId).toBe('phase-2');
    expect(nextPhase(phases, 'phase-2')?.phaseId).toBe('phase-3');
  });

  it('offers nothing after the last phase', () => {
    expect(nextPhase(phases, 'phase-3')).toBeNull();
  });

  it('starts from the first phase when the current one is unknown', () => {
    expect(nextPhase(phases, 'phase-x')?.phaseId).toBe('phase-1');
  });

  it('draws a worked example from the phase nights only', () => {
    const nights = ['a', 'b', 'c'];
    for (let i = 0; i < 20; i += 1) expect(nights).toContain(scenarioForPractice(phase(1, nights)));
    expect(scenarioForPractice(phase(1, []))).toBeNull();
  });
});
