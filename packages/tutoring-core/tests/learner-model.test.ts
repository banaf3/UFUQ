import { describe, expect, it } from 'vitest';

import {
  type IssuedTaskCues,
  KNOWLEDGE_COMPONENT_IDS,
  type LearnerModelState,
  posteriorOfPrerequisite,
  learningModeOf,
  processAttempt,
  provisionLearnerModel,
  replayAttempts,
  type ScaffoldState,
  type SubmittedAttempt,
  validateLearningConfiguration,
} from '../src/index.js';
import { type EvidenceHistoryEntry, isSkillMastered, supportToIssue } from '../src/index.js';
import {
  NON_ADAPTIVE_CONFIGURATION,
  SYNTHETIC_CONFIGURATION,
  SYNTHETIC_THRESHOLD,
} from './fixtures.js';

const cues = (scaffoldState: ScaffoldState | null): IssuedTaskCues => ({
  snapshotId: `snapshot-${scaffoldState ?? 'fixed'}`,
  cueConfigurationId: 'synthetic-cues',
  cueConfigurationVersion: '1',
  scaffoldState,
  cueIds: [],
});

const attempt = (
  state: LearnerModelState,
  response: SubmittedAttempt['response'],
  change: Partial<SubmittedAttempt> = {},
): SubmittedAttempt => ({
  knowledgeComponentId: 'KC-03',
  purpose: 'LEARNING',
  issuedCues: cues(state['KC-03'].scaffoldState),
  response,
  attemptKind: 'FIRST_ATTEMPT',
  accommodations: [],
  clientTelemetry: null,
  expectedMasteryRevision: state['KC-03'].mastery.masteryRevision,
  ...change,
});

describe('learning configuration', () => {
  it('validates an adaptive and a non-adaptive configuration', () => {
    expect(validateLearningConfiguration(SYNTHETIC_CONFIGURATION)).toEqual([]);
    expect(validateLearningConfiguration(NON_ADAPTIVE_CONFIGURATION)).toEqual([]);
    expect(learningModeOf(SYNTHETIC_CONFIGURATION)).toBe('ADAPTIVE');
    expect(learningModeOf(NON_ADAPTIVE_CONFIGURATION)).toBe('NON_ADAPTIVE');
  });

  it('requires every null component to name its owning decision', () => {
    const errors = validateLearningConfiguration({ ...NON_ADAPTIVE_CONFIGURATION, unresolved: [] });
    expect(errors).toContain('observationPolicy is null but not listed as unresolved.');
    expect(
      validateLearningConfiguration({
        ...NON_ADAPTIVE_CONFIGURATION,
        unresolved: NON_ADAPTIVE_CONFIGURATION.unresolved.map((item) => ({
          ...item,
          decisionId: 'TBD',
        })),
      }).length,
    ).toBeGreaterThan(0);
  });

  it('refuses an adaptive cue table without its policies, and policies without one', () => {
    expect(
      validateLearningConfiguration({
        ...SYNTHETIC_CONFIGURATION,
        scaffoldPolicy: null,
        unresolved: [{ field: 'scaffoldPolicy', decisionId: 'BKT-004', note: 'test' }],
      }),
    ).toContain(
      'An ADAPTIVE configuration needs parameters, an observation and a scaffold policy.',
    );
    expect(
      validateLearningConfiguration({
        ...NON_ADAPTIVE_CONFIGURATION,
        observationPolicy: SYNTHETIC_CONFIGURATION.observationPolicy,
        unresolved: NON_ADAPTIVE_CONFIGURATION.unresolved.filter(
          (item) => item.field !== 'observationPolicy',
        ),
      }),
    ).toContain('Observation or scaffold policies require an ADAPTIVE cue configuration.');
  });

  it('pins the knowledge-component list to the specification', () => {
    expect(
      validateLearningConfiguration({
        ...SYNTHETIC_CONFIGURATION,
        knowledgeComponents: SYNTHETIC_CONFIGURATION.knowledgeComponents.slice(0, 4),
      }).length,
    ).toBe(1);
  });
});

describe('learner model composition', () => {
  it('provisions all five KCs with the initial scaffold at once', () => {
    const state = provisionLearnerModel(SYNTHETIC_CONFIGURATION) as LearnerModelState;
    expect(Object.keys(state)).toEqual([...KNOWLEDGE_COMPONENT_IDS]);
    for (const kc of KNOWLEDGE_COMPONENT_IDS) {
      expect(state[kc]).toMatchObject({ scaffoldState: 'GUIDED', history: [] });
      expect(state[kc].mastery).toMatchObject({ masteryProbability: 0.2, masteryRevision: 0 });
    }
    expect(provisionLearnerModel({ ...SYNTHETIC_CONFIGURATION, bktParameters: null })).toBeNull();
  });

  it('fades guidance, then confirms independence, through typed decisions', () => {
    let state = provisionLearnerModel(SYNTHETIC_CONFIGURATION) as LearnerModelState;
    const run = (
      response: SubmittedAttempt['response'],
      change: Partial<SubmittedAttempt> = {},
    ) => {
      const result = processAttempt(
        state,
        SYNTHETIC_CONFIGURATION,
        attempt(state, response, change),
      );
      if (!result.ok) throw new Error(result.failure);
      state = result.nextState;
      return result.record;
    };
    const guided = run('SCORED_CORRECT');
    expect(guided.model.kind).toBe('TRANSITION_ONLY');
    expect(guided.scaffold).toMatchObject({ kind: 'SCAFFOLD_TRANSITION', toState: 'FADING' });
    expect(state['KC-03'].mastery.masteryProbability).toBeCloseTo(0.28, 15);

    const fadingOne = run('SCORED_CORRECT');
    expect(fadingOne.model.kind).toBe('OBSERVATION');
    expect(fadingOne.scaffold.kind).toBe('SCAFFOLD_UNCHANGED');
    expect(fadingOne.masteryThreshold.status).toBe('BELOW_THRESHOLD');

    const fadingTwo = run('SCORED_CORRECT');
    expect(state['KC-03'].mastery.masteryProbability).toBeCloseTo(0.912195121951, 12);
    expect(fadingTwo.masteryThreshold.status).toBe('MEETS_THRESHOLD');
    expect(fadingTwo.scaffold).toMatchObject({ toState: 'INDEPENDENT' });
    // Threshold reached, yet no independent evidence exists: two distinct concepts.
    expect(fadingTwo.independentConfirmation.status).toBe('NOT_INDEPENDENTLY_CONFIRMED');

    run('SCORED_CORRECT');
    const confirmed = run('SCORED_CORRECT');
    expect(confirmed.independentConfirmation.status).toBe('INDEPENDENTLY_CONFIRMED');

    const slip = run('SCORED_INCORRECT');
    expect(slip.scaffold).toMatchObject({
      toState: 'FADING',
      reasonCode: 'RESTORE_PARTIAL_GUIDANCE_AFTER_ERROR',
    });
    // Other KCs are untouched.
    expect(state['KC-01'].mastery.masteryRevision).toBe(0);
  });

  it('rejects a stale submission without changing state', () => {
    const state = provisionLearnerModel(SYNTHETIC_CONFIGURATION) as LearnerModelState;
    const first = processAttempt(state, SYNTHETIC_CONFIGURATION, attempt(state, 'SCORED_CORRECT'));
    if (!first.ok) throw new Error('first');
    const delayed = processAttempt(
      first.nextState,
      SYNTHETIC_CONFIGURATION,
      attempt(state, 'SCORED_INCORRECT', { expectedMasteryRevision: 0 }),
    );
    expect(delayed).toMatchObject({ ok: false, failure: 'STALE_MASTERY_REVISION' });
  });

  it('refuses a cue snapshot from the other configuration mode', () => {
    const state = provisionLearnerModel(SYNTHETIC_CONFIGURATION) as LearnerModelState;
    expect(
      processAttempt(
        state,
        SYNTHETIC_CONFIGURATION,
        attempt(state, 'SCORED_CORRECT', { issuedCues: cues(null) }),
      ),
    ).toMatchObject({ ok: false, failure: 'CUE_SNAPSHOT_MODE_MISMATCH' });
  });

  it('records an explicit no-op for every attempt when policies are unresolved', () => {
    const state = provisionLearnerModel(NON_ADAPTIVE_CONFIGURATION) as LearnerModelState;
    const result = processAttempt(
      state,
      NON_ADAPTIVE_CONFIGURATION,
      attempt(state, 'SCORED_CORRECT', { issuedCues: cues(null) }),
    );
    if (!result.ok) throw new Error(result.failure);
    expect(result.record.model).toMatchObject({
      kind: 'NO_MODEL_UPDATE',
      reasonCode: 'OBSERVATION_POLICY_UNRESOLVED',
      masteryUnchanged: 0.2,
      revisionUnchanged: 0,
    });
    expect(result.record.scaffold).toEqual({
      kind: 'SCAFFOLD_NOT_ADAPTIVE',
      reasonCode: 'SCAFFOLD_POLICY_UNRESOLVED',
    });
    expect(result.record.masteryThreshold.status).toBe('THRESHOLD_POLICY_UNRESOLVED');
  });

  it('replays deterministically', () => {
    const state = provisionLearnerModel(SYNTHETIC_CONFIGURATION) as LearnerModelState;
    const sequence: Omit<SubmittedAttempt, 'expectedMasteryRevision'>[] = [
      'SCORED_CORRECT',
      'SCORED_INCORRECT',
      'SCORED_CORRECT',
      'SCORED_UNCLASSIFIED',
      'SCORED_CORRECT',
    ].map((response, index) => {
      const { expectedMasteryRevision, ...rest } = attempt(
        state,
        response as SubmittedAttempt['response'],
        {
          knowledgeComponentId: index % 2 === 0 ? 'KC-03' : 'KC-01',
        },
      );
      void expectedMasteryRevision;
      return rest;
    });
    // Scaffold states advance during the sequence, so each attempt carries the cues issued
    // from the state current at that point.
    const withLiveCues = (input: typeof sequence) => {
      let live = state;
      return input.map((item) => {
        const value = { ...item, issuedCues: cues(live[item.knowledgeComponentId].scaffoldState) };
        const result = processAttempt(live, SYNTHETIC_CONFIGURATION, {
          ...value,
          expectedMasteryRevision: live[item.knowledgeComponentId].mastery.masteryRevision,
        });
        if (result.ok) live = result.nextState;
        return value;
      });
    };
    const resolved = withLiveCues(sequence);
    const first = replayAttempts(SYNTHETIC_CONFIGURATION, resolved);
    const second = replayAttempts(SYNTHETIC_CONFIGURATION, resolved);
    expect(second).toEqual(first);
    expect(first.records.map((record) => record.model.kind)).toEqual([
      'TRANSITION_ONLY',
      'TRANSITION_ONLY',
      'OBSERVATION',
      'NO_MODEL_UPDATE',
      'OBSERVATION',
    ]);
  });
});

describe('mastery needs an answer without help (IMP-032)', () => {
  const entry = (
    scaffoldStateAtIssue: EvidenceHistoryEntry['scaffoldStateAtIssue'],
    response: EvidenceHistoryEntry['response'] = 'SCORED_CORRECT',
    attemptKind: EvidenceHistoryEntry['attemptKind'] = 'FIRST_ATTEMPT',
  ): EvidenceHistoryEntry => ({
    purpose: 'LEARNING',
    scaffoldStateAtIssue,
    attemptKind,
    response,
  });
  const support = (...history: EvidenceHistoryEntry[]) =>
    supportToIssue(
      {
        mastery: { masteryProbability: 0.5, masteryRevision: 1 } as never,
        scaffoldState: 'FADING',
        history,
      },
      SYNTHETIC_THRESHOLD,
    );

  it('is not reached with help, however often', () => {
    const helped = Array.from({ length: 6 }, () => entry('FADING'));
    expect(isSkillMastered(0.99, helped, SYNTHETIC_THRESHOLD)).toBe(false);
    const passed = [...helped, entry('INDEPENDENT')];
    expect(isSkillMastered(0.99, passed, SYNTHETIC_THRESHOLD)).toBe(true);
    expect(isSkillMastered(0.8, passed, SYNTHETIC_THRESHOLD)).toBe(false);
    // A second try, or a newer miss without help, does not count as passing.
    const retried = [
      entry('INDEPENDENT', 'SCORED_INCORRECT'),
      entry('INDEPENDENT', 'SCORED_CORRECT', 'RETRY_AFTER_FEEDBACK'),
    ];
    expect(isSkillMastered(0.99, retried, SYNTHETIC_THRESHOLD)).toBe(false);
    // One slip straight after a pass is forgiven while the estimate stays high (report table
    // 2-5); a second one is not, and a drop below the threshold never is.
    const slipped = [...passed, ...retried];
    expect(isSkillMastered(0.9, slipped, SYNTHETIC_THRESHOLD)).toBe(true);
    expect(isSkillMastered(0.8, slipped, SYNTHETIC_THRESHOLD)).toBe(false);
    expect(isSkillMastered(0.9, [...slipped, ...retried], SYNTHETIC_THRESHOLD)).toBe(false);
    // After the slip it was practised with help: a new pass without help is needed.
    expect(isSkillMastered(0.9, [...slipped, entry('FADING')], SYNTHETIC_THRESHOLD)).toBe(false);
  });

  it('asks without help after a correct first try, and helps again after a miss', () => {
    expect(support()).toBe('FADING');
    expect(support(entry('FADING'))).toBe('INDEPENDENT');
    expect(support(entry('FADING'), entry('INDEPENDENT', 'SCORED_INCORRECT'))).toBe('FADING');
    expect(
      support(
        entry('FADING', 'SCORED_INCORRECT'),
        entry('FADING', 'SCORED_CORRECT', 'RETRY_AFTER_FEEDBACK'),
      ),
    ).toBe('FADING');
  });
});

describe('a task that builds on an earlier skill (IMP-033)', () => {
  const configuration = SYNTHETIC_CONFIGURATION;
  const parameters = configuration.bktParameters!;
  const start = (jady: number, north: number, support: ScaffoldState): LearnerModelState => {
    const fresh = provisionLearnerModel(configuration)!;
    const set = (kc: 'KC-03' | 'KC-04', masteryProbability: number) => ({
      ...fresh[kc],
      mastery: { ...fresh[kc].mastery, masteryProbability },
    });
    return {
      ...fresh,
      'KC-03': set('KC-03', jady),
      'KC-04': { ...set('KC-04', north), scaffoldState: support },
    };
  };
  const north = (
    state: LearnerModelState,
    response: SubmittedAttempt['response'],
    change: Partial<SubmittedAttempt> = {},
  ) =>
    processAttempt(
      state,
      configuration,
      attempt(state, response, {
        knowledgeComponentId: 'KC-04',
        issuedCues: cues(state['KC-04'].scaffoldState),
        expectedMasteryRevision: state['KC-04'].mastery.masteryRevision,
        prerequisite: 'KC-03',
        ...change,
      }),
    );

  it('blames the weaker skill for a miss, by exact Bayes over both skills', () => {
    // P(miss | known) = 1 - (p2 (1 - S) + (1 - p2) G), P(miss | unknown) = 1 - G.
    const weakNorth = posteriorOfPrerequisite(0.95, 0.2, 'INCORRECT', parameters)!;
    const strongNorth = posteriorOfPrerequisite(0.95, 0.95, 'INCORRECT', parameters)!;
    expect(weakNorth).toBeCloseTo((0.95 * 0.66) / (0.95 * 0.66 + 0.05 * 0.8), 12);
    expect(strongNorth).toBeCloseTo((0.95 * 0.135) / (0.95 * 0.135 + 0.05 * 0.8), 12);
    expect(strongNorth).toBeLessThan(0.85);
    expect(weakNorth).toBeGreaterThan(0.85);
    expect(posteriorOfPrerequisite(0.5, 0.95, 'CORRECT', parameters)!).toBeGreaterThan(0.5);
  });

  it('lowers the earlier skill on a miss without help, with its own revision', () => {
    const state = start(0.95, 0.95, 'INDEPENDENT');
    const result = north(state, 'SCORED_INCORRECT');
    if (!result.ok) throw new Error('refused');
    expect(result.record.prerequisite).toMatchObject({
      knowledgeComponentId: 'KC-03',
      evidence: 'INCORRECT',
      priorRevision: 0,
      nextRevision: 1,
    });
    expect(result.nextState['KC-03'].mastery.masteryProbability).toBeLessThan(0.85);
    // Not an answer to the earlier skill's own question: its history and support stay.
    expect(result.nextState['KC-03'].history).toEqual(state['KC-03'].history);
    expect(result.nextState['KC-03'].scaffoldState).toBe(state['KC-03'].scaffoldState);
    expect(result.nextState['KC-01']).toBe(state['KC-01']);
  });

  it('says nothing about the earlier skill with full help, on a retry, or when it was just asked', () => {
    const none = (state: LearnerModelState, change: Partial<SubmittedAttempt> = {}) => {
      const result = north(state, 'SCORED_INCORRECT', change);
      if (!result.ok) throw new Error('refused');
      expect(result.record.prerequisite).toBeNull();
      expect(result.nextState['KC-03']).toBe(state['KC-03']);
    };
    none(start(0.95, 0.95, 'GUIDED'));
    none(start(0.95, 0.95, 'INDEPENDENT'), { attemptKind: 'RETRY_AFTER_FEEDBACK' });
    none(start(0.95, 0.95, 'INDEPENDENT'), { prerequisite: null });
  });

  it('counts a correct answer for the earlier skill only without help', () => {
    const after = (support: ScaffoldState) => {
      const result = north(start(0.5, 0.95, support), 'SCORED_CORRECT');
      if (!result.ok) throw new Error('refused');
      return result.nextState['KC-03'].mastery.masteryProbability;
    };
    expect(after('FADING')).toBe(0.5);
    expect(after('INDEPENDENT')).toBeGreaterThan(0.5);
  });
});
