import { describe, expect, it } from 'vitest';

import type { LearningPhaseV2, SkillProgressV1, TutoringTraceV2 } from '@ufuq/contracts';

import {
  anotherRound,
  phaseStatus,
  nextPhase,
  nextUp,
  phaseRing,
  phaseToPractise,
  scenarioForPractice,
  segmentPath,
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

  it('leads to the first phase not finished yet, in path order', () => {
    expect(nextUp(phases, new Set())?.order).toBe(1);
    expect(nextUp(phases, new Set(['phase-1']))?.order).toBe(2);
    // A later phase finished first does not hide the earlier one.
    expect(nextUp(phases, new Set(['phase-1', 'phase-3']))?.order).toBe(2);
    expect(nextUp(phases, new Set(['phase-1', 'phase-2', 'phase-3']))).toBeNull();
  });

  it('offers practice for a tried skill beside the next phase, never instead of it', () => {
    const path: LearningPhaseV2[] = [
      phase(1),
      { ...phase(2), ringSkillIds: ['KC-01'] },
      { ...phase(3), ringSkillIds: ['KC-02'] },
    ];
    const weak = skillRecordsFromProgress([skill('KC-01', 1, false)]);
    expect(phaseToPractise(path, new Map(), new Set())).toBeNull();
    expect(phaseToPractise(path, weak, new Set())).toBeNull();
    const completed = new Set(['phase-2']);
    expect(phaseToPractise(path, weak, completed)?.order).toBe(2);
    expect(
      phaseToPractise(path, skillRecordsFromProgress([skill('KC-01', 2, true)]), completed),
    ).toBeNull();
    // Next still opens the following phase.
    expect(nextPhase(path, 'phase-2')?.order).toBe(3);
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
  mastered: meetsMasteryThreshold,
  nextWithoutHelp: correct > 0,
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
  mastered: masteryThresholdStatus === 'MEETS_THRESHOLD',
  nextWithoutHelp: responseStatus === 'SCORED_CORRECT',
  independentConfirmationStatus: 'NOT_INDEPENDENTLY_CONFIRMED',
  prerequisite: null,
});

describe('phase rings', () => {
  const labels = { 'KC-01': 'Find Banāt Naʿsh', 'KC-03': 'Find al-Jady' };
  const banat: LearningPhaseV2 = { ...phase(2), ringSkillIds: ['KC-01', 'KC-03'] };

  it('takes "mastered" away from the earlier skill a later answer builds on (IMP-033)', () => {
    const before = skillRecordsFromProgress([skill('KC-03', 1, true), skill('KC-04', 1, true)]);
    const after = withTrace(before, {
      ...trace('KC-04', 'SCORED_INCORRECT', 'BELOW_THRESHOLD'),
      prerequisite: {
        knowledgeComponentId: 'KC-03',
        masteryBefore: 0.95,
        masteryAfter: 0.76,
        revisionBefore: 2,
        revisionAfter: 3,
        masteredBefore: true,
        mastered: false,
        nextWithoutHelp: true,
      },
    });
    expect(after.get('KC-03')).toMatchObject({ mastered: false, nextWithoutHelp: true });
    expect(before.get('KC-03')).toMatchObject({ mastered: true });
  });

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

  it('asks for another round until every skill of the phase is mastered', () => {
    const helped = new Map([['KC-01', { finished: true, mastered: false, nextWithoutHelp: true }]]);
    // One skill missed: the round is mixed, never announced as without help.
    expect(anotherRound(banat, helped)).toEqual({
      withoutHelp: ['KC-01'],
      withHelp: ['KC-03'],
      reviewWithHelp: [],
    });
    expect(anotherRound(banat, new Map())).toEqual({
      withoutHelp: [],
      withHelp: ['KC-01', 'KC-03'],
      reviewWithHelp: [],
    });
    const done = { finished: true, mastered: true };
    expect(anotherRound(banat, new Map([...helped, ['KC-03', done]]))).toEqual({
      withoutHelp: ['KC-01', 'KC-03'],
      withHelp: [],
      reviewWithHelp: [],
    });
    const all = new Map([
      ['KC-01', done],
      ['KC-03', done],
    ]);
    expect(anotherRound(banat, all)).toBeNull();
    expect(phaseStatus(banat, new Set())).toBe('NOT_YET');
    expect(phaseStatus(banat, new Set([banat.phaseId]))).toBe('FINISHED');
  });

  it('says when a quick review still comes with help, only for a skill that was tried', () => {
    const north: LearningPhaseV2 = {
      ...phase(4),
      ringSkillIds: ['KC-04'],
      reviewSkillIds: ['KC-01', 'KC-02'],
    };
    const ready = { finished: true, mastered: false, attempted: true, nextWithoutHelp: true };
    const missed = { ...ready, nextWithoutHelp: false };
    expect(
      anotherRound(
        north,
        new Map([
          ['KC-04', ready],
          ['KC-01', missed],
        ]),
      ),
    ).toEqual({
      withoutHelp: ['KC-04'],
      withHelp: [],
      reviewWithHelp: ['KC-01'],
    });
    // A review never holds the phase back.
    expect(
      anotherRound(
        north,
        new Map([
          ['KC-04', { ...ready, mastered: true }],
          ['KC-01', missed],
        ]),
      ),
    ).toBeNull();
  });

  it('follows each answer: a correct one finishes the skill, the threshold decides mastery', () => {
    let records = withTrace(new Map(), trace('KC-01', 'SCORED_INCORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toMatchObject({ finished: false, mastered: false });
    records = withTrace(records, trace('KC-01', 'SCORED_CORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toMatchObject({ finished: true, mastered: false });
    records = withTrace(records, trace('KC-01', 'SCORED_CORRECT', 'MEETS_THRESHOLD'));
    records = withTrace(records, trace('KC-03', 'SCORED_CORRECT', 'MEETS_THRESHOLD'));
    expect(phaseRing(banat, records, new Set(), labels).complete).toBe(true);
    // Mastery can fall again after errors; the skill stays finished.
    records = withTrace(records, trace('KC-01', 'SCORED_INCORRECT', 'BELOW_THRESHOLD'));
    expect(records.get('KC-01')).toMatchObject({ finished: true, mastered: false });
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
