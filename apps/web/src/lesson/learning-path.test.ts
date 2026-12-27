import { describe, expect, it } from 'vitest';

import type { LearningPhaseV2, SkillProgressV1, TutoringTraceV2 } from '@ufuq/contracts';

import {
  nextPhase,
  phaseRing,
  scenarioForPractice,
  segmentPath,
  suggestedPhase,
  skillRecordsFromProgress,
  withTrace,
} from './learning-path.js';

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

  it('suggests a worked example without treating shared skills as phase completions', () => {
    const path: LearningPhaseV2[] = [
      { ...phase(3), ringSkillIds: ['KC-02', 'KC-01'] },
      { ...phase(2), ringSkillIds: ['KC-01'] },
      phase(1),
      phase(4, []),
    ];
    const watched = new Set(['phase-1']);
    expect(suggestedPhase(path, new Map(), new Set())?.order).toBe(1);
    expect(suggestedPhase(path, new Map(), watched)?.order).toBe(2);
    const oneCorrect = skillRecordsFromProgress([skill('KC-01', 1, false)]);
    expect(suggestedPhase(path, oneCorrect, watched)?.order).toBe(2);
    watched.add('phase-2');
    expect(suggestedPhase(path, oneCorrect, watched)?.order).toBe(3);
    watched.add('phase-3');
    expect(suggestedPhase(path, oneCorrect, watched)?.order).toBe(2);
    expect(
      suggestedPhase(path, skillRecordsFromProgress([skill('KC-01', 2, true)]), watched)?.order,
    ).toBe(3);
    expect(suggestedPhase([], new Map(), watched)).toBeNull();
  });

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

const skill = (
  knowledgeComponentId: string,
  correct: number,
  meetsMasteryThreshold: boolean,
): SkillProgressV1 => ({
  knowledgeComponentId,
  name: knowledgeComponentId,
  masteryProbability: meetsMasteryThreshold ? 0.9 : 0.3,
  scaffoldState: 'FADING',
  meetsMasteryThreshold,
  attempts: correct + 1,
  correct,
  lastUpdated: null,
});

const trace = (
  knowledgeComponentId: string,
  responseStatus: string,
  masteryThresholdStatus: string,
): TutoringTraceV2 => ({
  knowledgeComponentId: knowledgeComponentId as TutoringTraceV2['knowledgeComponentId'],
  mode: 'ADAPTIVE',
  responseStatus,
  attemptKind: 'FIRST_ATTEMPT',
  observationDecision: 'OBSERVATION_FROM_SCORE',
  observationReasonCode: 'X',
  modelDecision: 'OBSERVATION',
  modelReasonCode: 'X',
  masteryBefore: 0.2,
  masteryAfter: 0.5,
  revisionBefore: 0,
  revisionAfter: 1,
  scaffoldDecision: 'SCAFFOLD_UNCHANGED',
  scaffoldFrom: 'FADING',
  scaffoldTo: 'FADING',
  scaffoldReasonCode: 'X',
  masteryThresholdStatus,
  independentConfirmationStatus: 'NOT_INDEPENDENTLY_CONFIRMED',
});

describe('phase rings', () => {
  const labels = { 'KC-01': 'Find Banāt Naʿsh', 'KC-03': 'Find al-Jady' };
  const banat: LearningPhaseV2 = { ...phase(2), ringSkillIds: ['KC-01', 'KC-03'] };

  it('has one segment per skill, in ring order, with the server decision for each', () => {
    const records = skillRecordsFromProgress([
      skill('KC-01', 2, true),
      skill('KC-03', 1, false),
      skill('KC-04', 0, false),
    ]);
    const ring = phaseRing(banat, records, new Set(), labels);
    expect(ring.segments).toEqual([
      { key: 'KC-01', label: 'Find Banāt Naʿsh', status: 'MASTERED' },
      { key: 'KC-03', label: 'Find al-Jady', status: 'FINISHED' },
    ]);
    expect(ring.complete).toBe(false);
    expect(phaseRing(banat, new Map(), new Set(), labels).segments.map((s) => s.status)).toEqual([
      'NOT_YET',
      'NOT_YET',
    ]);
  });

  it('follows each answer: a correct one finishes the skill, the threshold decides mastery', () => {
    let records = withTrace(new Map(), trace('KC-01', 'SCORED_INCORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toEqual({ attempted: true, finished: false, mastered: false });
    records = withTrace(records, trace('KC-01', 'SCORED_CORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toEqual({ attempted: true, finished: true, mastered: false });
    records = withTrace(records, trace('KC-01', 'SCORED_CORRECT', 'MEETS_THRESHOLD'));
    records = withTrace(records, trace('KC-03', 'SCORED_CORRECT', 'MEETS_THRESHOLD'));
    expect(phaseRing(banat, records, new Set(), labels).complete).toBe(true);
    // Mastery can fall again after errors; the skill stays finished.
    records = withTrace(records, trace('KC-01', 'SCORED_INCORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toEqual({ attempted: true, finished: true, mastered: false });
  });

  it('gives the orientation phase one segment, finished once watched', () => {
    const ring = phaseRing(phase(1), new Map(), new Set(['phase-1']), labels);
    expect(ring.segments).toEqual([
      { key: 'phase-1', label: 'Watch to the end', status: 'FINISHED' },
    ]);
    expect(ring.complete).toBe(true);
  });

  it('draws separate arcs clockwise from the top, and a whole circle for one segment', () => {
    // Two segments with a 20° gap: the first runs from 10° to 170°, clockwise from the top.
    expect(segmentPath(0, 2, 10, 20, 20)).toBe('M 21.736 10.152 A 10 10 0 0 1 21.736 29.848');
    expect(segmentPath(0, 1, 10, 20, 20)).toBe(
      'M 20.000 10.000 A 10 10 0 1 1 20.000 30.000 A 10 10 0 1 1 20.000 10.000',
    );
  });
});
