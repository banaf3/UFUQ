import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { sphericalInitialBearing } from '@ufuq/astronomy-core';
import { canonicalJson } from '@ufuq/catalogue-schema';
import type {
  LearnerTraceResponseV2,
  LessonSessionV2,
  LessonStepPromptV2,
  SkyOverlayV2,
  SkyViewV2,
  StepFeedbackV2,
  WalkthroughV2,
} from '@ufuq/contracts';

import { createApp, defaultDataDirectory } from './app.js';
import { evaluateRouteEligibility } from './lesson/lesson-service.js';

type App = ReturnType<typeof createApp>;
const V2 = 'lesson.v2';

async function newLearner(app: App): Promise<string> {
  const response = await request(app).post('/api/v2/development-learners').send({});
  expect(response.status).toBe(201);
  return response.body.learnerId as string;
}

/** Star directions of each created lesson, so tests can "put the circle" on a handle. */
const lessonStars = new Map<string, Map<string, readonly number[]>>();

/** A pointing answer for a star handle: the circle on its direction at a 60 degree field. */
function pointAnswer(lessonId: string, handle: string) {
  const enu = lessonStars.get(lessonId)?.get(handle);
  if (!enu) return null;
  return {
    kind: 'SKY_POINT',
    azimuthRadians: Math.atan2(enu[0] as number, enu[1] as number),
    altitudeRadians: Math.asin(enu[2] as number),
    fovRadians: Math.PI / 3,
  };
}

async function createLesson(
  app: App,
  learnerId: string,
  scenarioId: string,
  change: Record<string, unknown> = {},
) {
  const response = await request(app)
    .post('/api/v2/lessons')
    .send({
      contractVersion: V2,
      datasetId: 'synthetic-technical',
      executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
      scenarioId,
      learnerId,
      sessionPurpose: 'LEARNING',
      ...change,
    });
  const body = response.body as LessonSessionV2;
  if (response.status === 201)
    lessonStars.set(body.lessonId, new Map(body.stars.map((s) => [s.handle, s.enu])));
  return response;
}

/**
 * Tests name a star by its handle ({ kind: 'STAR_SELECTION', starHandle }) for brevity; the
 * API takes the pointed direction, so the helper turns the handle into the circle's place.
 */
function submitter(app: App, lessonId: string) {
  return (stepId: string, answer: unknown, extra: Record<string, unknown> = {}) => {
    const named = answer as { kind?: string; starHandle?: string; correct?: boolean };
    const pointed =
      named.kind === 'STAR_SELECTION' &&
      named.starHandle !== undefined &&
      named.correct === undefined
        ? pointAnswer(lessonId, named.starHandle)
        : null;
    return request(app)
      .post(`/api/v2/lessons/${lessonId}/steps/${stepId}/responses`)
      .send({ contractVersion: V2, answer: pointed ?? answer, ...extra });
  };
}

const overlay = <K extends SkyOverlayV2['kind']>(step: LessonStepPromptV2 | null, kind: K) =>
  step?.overlays.find((o): o is Extract<SkyOverlayV2, { kind: K }> => o.kind === kind);

/** The guided worked example reveals the answer handles; tests read them from the cues. */
const outlineMembers = (step: LessonStepPromptV2 | null) =>
  overlay(step, 'PATTERN_OUTLINE')?.memberHandles ?? [];

describe('GET /health', () => {
  it('reports the API as healthy', async () => {
    const response = await request(createApp()).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'api', phase: 'adaptive-tutoring' });
  });
});

describe('server composition', () => {
  it('omits the development identity unless explicitly composed (IMP-016)', async () => {
    const app = createApp();
    const list = await request(app).get('/api/v2/datasets');
    expect(list.body.developmentIdentityEnabled).toBe(false);
    expect((await request(app).post('/api/v2/development-learners').send({})).status).toBe(403);
    const lesson = await createLesson(app, 'dev-learner-0', 'synthetic-scenario-a');
    expect(lesson.status).toBe(403);
    expect(lesson.body.error).toBe('DEVELOPMENT_IDENTITY_DISABLED');
  });

  it('lists datasets with approval and learning modes; review preview stays off', async () => {
    const response = await request(createApp({ enableDevelopmentIdentity: true })).get(
      '/api/v2/datasets',
    );
    const byId = Object.fromEntries(
      response.body.datasets.map((d: { datasetId: string }) => [d.datasetId, d]),
    );
    expect(byId['profile-v1-umpsa-pekan'].executionScopes).toEqual(['SCIENTIFIC_PROFILE_V1']);
    // The report's provisional values (owner instruction 2026-11-15), still REVIEW_REQUIRED.
    expect(byId['profile-v1-umpsa-pekan'].learningMode).toBe('ADAPTIVE');
    expect(byId['synthetic-technical'].learningMode).toBe('ADAPTIVE');
  });
});

describe('adaptive lesson API (synthetic technical fixture)', () => {
  const app = createApp({ enableDevelopmentIdentity: true });

  it('selects the route from data and keeps targets server-side', async () => {
    const learner = await newLearner(app);
    const response = await createLesson(app, learner, 'synthetic-scenario-a');
    expect(response.status).toBe(201);
    const lesson = response.body as LessonSessionV2;
    expect(lesson.routeTitle).toBe('Synthetic route A');
    expect(lesson.provenance.learningConfiguration.mode).toBe('ADAPTIVE');
    const serialized = JSON.stringify({ ...lesson, currentStep: null });
    expect(serialized).not.toMatch(/synthetic-star-|starId|memberStarIds|azimuthRadians/);
    expect(lesson.currentStep).toMatchObject({
      taskKind: 'IDENTIFY_PATTERN_MEMBER',
      knowledgeComponentId: 'KC-02',
      support: {
        mode: 'ADAPTIVE',
        scaffoldState: 'GUIDED',
        cueIds: ['TARGET_OUTLINE', 'SHAPE_HINT_TEXT'],
      },
      hints: ['Synthetic zigzag of five stars.'],
    });
  });

  it('runs the journey, records typed decisions and fades support across lessons', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const submit = submitter(app, lesson.lessonId);
    const helper = outlineMembers(lesson.currentStep);
    const outsider = lesson.stars.find(
      (s) => !s.belowGeometricHorizon && !helper.includes(s.handle),
    )?.handle as string;

    const wrong = (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: outsider }))
      .body as StepFeedbackV2;
    expect(wrong.result).toBe('INCORRECT');
    expect(wrong).not.toHaveProperty('acceptedStarHandle');
    expect(wrong.trace).toMatchObject({
      knowledgeComponentId: 'KC-02',
      attemptKind: 'FIRST_ATTEMPT',
      modelDecision: 'TRANSITION_ONLY',
      scaffoldDecision: 'SCAFFOLD_UNCHANGED',
    });
    expect(wrong.nextStep?.stepId).toBe('step-1');
    const retry = (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: helper[0] }))
      .body as StepFeedbackV2;
    expect(retry.result).toBe('CORRECT');
    // A figure is lit as a whole, without a mark on one star; a single star is marked.
    expect(retry).not.toHaveProperty('acceptedStarHandle');
    expect(retry.overlays.map((o) => o.kind)).toContain('FIGURE_HIGHLIGHT');
    expect(retry.trace).toMatchObject({
      attemptKind: 'RETRY_AFTER_FEEDBACK',
      modelDecision: 'NO_MODEL_UPDATE',
      modelReasonCode: 'RETRY_NOT_INDEPENDENT_EVIDENCE',
    });

    const step2 = retry.nextStep as LessonStepPromptV2;
    expect(step2.support).toMatchObject({
      scaffoldState: 'GUIDED',
      cueIds: ['SOURCE_PATTERN_OUTLINE', 'GUIDE_LINE_FULL'],
    });
    const arc = overlay(step2, 'GUIDE_ARC');
    const target = arc?.handles.at(-1) as string;
    // Handles are random per lesson; the same scenario gives the same directions.
    const enuOf = (handle: string) => lesson.stars.find((s) => s.handle === handle)?.enu;
    const helperEnu = enuOf(helper[0] as string);
    const targetEnu = enuOf(target);
    const second = (await submit('step-2', { kind: 'STAR_SELECTION', starHandle: target }))
      .body as StepFeedbackV2;
    expect(second.acceptedStarHandle).toBe(target);
    expect(second.trace).toMatchObject({ scaffoldFrom: 'GUIDED', scaffoldTo: 'FADING' });
    expect(second.nextStep?.overlays.map((o) => o.kind)).toEqual([
      'STAR_LABEL',
      'VERTICAL_TO_HORIZON',
    ]);
    expect(second.nextStep?.hideCardinalLabels).toBe(true);

    const far = (await submit('step-3', { kind: 'DIRECTION', azimuthRadians: 0.5 }))
      .body as StepFeedbackV2;
    expect(far).not.toHaveProperty('acceptedStarHandle');
    expect(far.result).toBe('INCORRECT');
    expect(far.feedback).toContain('You are not facing True North yet');
    expect(far.feedback).not.toMatch(/\d degrees|°/);
    const near = (await submit('step-3', { kind: 'DIRECTION', azimuthRadians: 0.1 }))
      .body as StepFeedbackV2;
    expect(near.result).toBe('CORRECT');
    expect(near.measurement?.angularDifferenceRadians).toBeCloseTo(0.1, 12);
    expect(near.completed).toBe(false);
    expect(near.nextStep?.knowledgeComponentId).toBe('KC-05');
    // The Qibla task has the marker and four plain lines, never letters (IMP-033).
    expect(near.nextStep).toMatchObject({
      compassRing: true,
      directionLines: true,
      hideCardinalLabels: true,
    });
    expect(second.nextStep).toMatchObject({ compassRing: true, directionLines: false });
    expect(lesson.currentStep?.compassRing).toBe(false);
    // The Qibla is computed for the observer: here the synthetic observer and destination.
    const qibla = sphericalInitialBearing(
      { latitudeDegrees: 3.5, longitudeDegrees: 103.4 },
      { latitudeDegrees: 20, longitudeDegrees: 40 },
    );
    if (qibla.kind !== 'BEARING') throw new Error('degenerate synthetic geometry');
    const turned = (
      await submit('step-4', { kind: 'DIRECTION', azimuthRadians: qibla.azimuthRadians - 0.05 })
    ).body as StepFeedbackV2;
    expect(turned.result).toBe('CORRECT');
    expect(turned.feedback).toContain('You are facing the Qibla');
    expect(turned.feedback).not.toMatch(/\d degrees|°/);
    expect(turned.measurement?.angularDifferenceRadians).toBeCloseTo(0.05, 9);
    expect(turned.trace?.knowledgeComponentId).toBe('KC-05');
    expect(turned.completed).toBe(true);
    // A correct Qibla answer shows the green Qibla line, never the orange arc.
    expect(turned.overlays.map((o) => o.kind)).toContain('QIBLA_MARK');
    expect(turned.overlays.map((o) => o.kind)).not.toContain('HORIZON_ARC');

    // Lesson 2: the al-Jady-type step is now issued in FADING with a partial guide.
    const fading = async () => {
      const next = (await createLesson(app, learner, 'synthetic-scenario-a'))
        .body as LessonSessionV2;
      const byEnu = (enu: unknown) =>
        next.stars.find((s) => JSON.stringify(s.enu) === JSON.stringify(enu))?.handle as string;
      const go = submitter(app, next.lessonId);
      const first = (await go('step-1', { kind: 'STAR_SELECTION', starHandle: byEnu(helperEnu) }))
        .body as StepFeedbackV2;
      expect(first.result).toBe('CORRECT');
      return { go, step2: first.nextStep as LessonStepPromptV2, target: byEnu(targetEnu) };
    };
    const two = await fading();
    expect(two.step2.support).toMatchObject({
      scaffoldState: 'FADING',
      cueIds: ['SOURCE_PATTERN_OUTLINE', 'GUIDE_LINE_PARTIAL'],
    });
    const partial = overlay(two.step2, 'GUIDE_ARC_PARTIAL');
    expect(partial?.endEnu.length).toBe(3);
    expect(JSON.stringify(two.step2)).not.toContain(two.target);
    const observed = (await two.go('step-2', { kind: 'STAR_SELECTION', starHandle: two.target }))
      .body as StepFeedbackV2;
    expect(observed.trace).toMatchObject({
      modelDecision: 'OBSERVATION',
      scaffoldDecision: 'SCAFFOLD_UNCHANGED',
    });

    const three = await fading();
    const promoted = (
      await three.go('step-2', { kind: 'STAR_SELECTION', starHandle: three.target })
    ).body as StepFeedbackV2;
    expect(promoted.trace).toMatchObject({
      scaffoldTo: 'INDEPENDENT',
      scaffoldReasonCode: 'INDEPENDENT_AFTER_FADING_SUCCESS',
      masteryThresholdStatus: 'MEETS_THRESHOLD',
      independentConfirmationStatus: 'NOT_INDEPENDENTLY_CONFIRMED',
    });
    expect(promoted.trace?.masteryAfter).toBeCloseTo(0.912195121951, 12);

    const four = await fading();
    expect(four.step2.support).toMatchObject({ scaffoldState: 'INDEPENDENT', cueIds: [] });
    expect(four.step2.overlays).toEqual([]);

    const trace = (await request(app).get(`/api/v2/development-learners/${learner}/trace`))
      .body as LearnerTraceResponseV2;
    expect(trace.attempts.filter((a) => a.knowledgeComponentId === 'KC-03').length).toBe(3);
  });

  it('rejects delayed evidence after newer learning and reissues the task', async () => {
    const learner = await newLearner(app);
    const first = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const second = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const helper = outlineMembers(first.currentStep)[0] as string;
    await submitter(app, first.lessonId)('step-1', { kind: 'STAR_SELECTION', starHandle: helper });
    const secondHelper = outlineMembers(second.currentStep)[0] as string;
    const stale = await submitter(app, second.lessonId)('step-1', {
      kind: 'STAR_SELECTION',
      starHandle: secondHelper,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe('STALE_MASTERY_REVISION');
    expect(stale.body.reissuedStep.support.scaffoldState).toBe('FADING');
    expect(stale.body.reissuedStep.support.cueSnapshotId).not.toBe(
      second.currentStep?.support.cueSnapshotId,
    );
    const replay = await submitter(app, second.lessonId)('step-1', {
      kind: 'STAR_SELECTION',
      starHandle: secondHelper,
    });
    expect(replay.status).toBe(200);
    expect(replay.body.attempt).toBe(1);
  });

  it('stores client telemetry apart from evidence and never upgrades assistance', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const response = await submitter(app, lesson.lessonId)(
      'step-1',
      { kind: 'STAR_SELECTION', starHandle: outlineMembers(lesson.currentStep)[0] },
      { clientTelemetry: { renderedCueIds: [] } },
    );
    expect(response.body.trace.observationDecision).toBe('TRANSITION_ONLY');
    const trace = (await request(app).get(`/api/v2/development-learners/${learner}/trace`))
      .body as LearnerTraceResponseV2;
    expect(trace.attempts[0]).toMatchObject({
      clientTelemetry: { renderedCueIds: [] },
      issuedCueIds: ['TARGET_OUTLINE', 'SHAPE_HINT_TEXT'],
    });
  });

  it('scores the select-every-member task by exact set equality', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-b'))
      .body as LessonSessionV2;
    expect(lesson.routeTitle).toBe('Synthetic route B');
    expect(lesson.currentStep).toMatchObject({
      taskKind: 'SELECT_ALL_PATTERN_MEMBERS',
      knowledgeComponentId: 'KC-01',
    });
    const members = outlineMembers(lesson.currentStep);
    expect(members.length).toBe(7);
    const submit = submitter(app, lesson.lessonId);
    expect(
      (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: members[0] })).status,
    ).toBe(400);
    const partial = await submit('step-1', {
      kind: 'STAR_SET_SELECTION',
      starHandles: members.slice(1),
    });
    expect(partial.body.result).toBe('INCORRECT');
    const full = await submit('step-1', {
      kind: 'STAR_SET_SELECTION',
      starHandles: [...members].reverse(),
    });
    expect(full.body.result).toBe('CORRECT');
  });

  it('rejects client correctness, malformed evidence, evaluation sessions and unknown learners', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const submit = submitter(app, lesson.lessonId);
    expect(
      (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: 'x', correct: true })).status,
    ).toBe(400);
    expect((await submit('step-1', { kind: 'DIRECTION', azimuthRadians: 'north' })).status).toBe(
      400,
    );
    expect(
      (
        await submit(
          'step-1',
          { kind: 'STAR_SELECTION', starHandle: 'x' },
          { scaffoldState: 'INDEPENDENT' },
        )
      ).status,
    ).toBe(400);
    const evaluation = await createLesson(app, learner, 'synthetic-scenario-a', {
      sessionPurpose: 'POST_TEST',
    });
    expect(evaluation.status).toBe(422);
    expect(evaluation.body.error).toBe('SESSION_PURPOSE_NOT_ENABLED');
    expect((await createLesson(app, 'dev-learner-unknown', 'synthetic-scenario-a')).status).toBe(
      404,
    );
  });

  it('fails closed for unapproved ProfileV1 data and unknown scopes', async () => {
    const learner = await newLearner(app);
    const real = { datasetId: 'profile-v1-umpsa-pekan', scenarioId: 'scenario-2025-11-15-evening' };
    const strict = await createLesson(app, learner, real.scenarioId, {
      ...real,
      executionScope: 'SCIENTIFIC_PROFILE_V1',
    });
    expect(strict.status).toBe(422);
    const preview = await createLesson(app, learner, real.scenarioId, {
      ...real,
      executionScope: 'REVIEW_PREVIEW',
    });
    expect(preview.status).toBe(403);
  });
});

describe('non-adaptive configuration (policies unresolved)', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ufuq-learning-'));
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it('records explicit no-ops and keeps a fixed presentation', async () => {
    cpSync(join(defaultDataDirectory(), 'synthetic'), join(directory, 'synthetic'), {
      recursive: true,
    });
    const path = join(directory, 'synthetic', 'synthetic-learning-configuration-v1.json');
    const envelope = JSON.parse(readFileSync(path, 'utf8'));
    // Every policy unresolved and a fixed presentation: the NON_ADAPTIVE shape.
    envelope.payload = {
      ...envelope.payload,
      masteryThreshold: null,
      independentConfirmation: null,
      observationPolicy: null,
      scaffoldPolicy: null,
      cueConfiguration: {
        kind: 'NON_ADAPTIVE_FIXED',
        configurationId: 'fixed',
        configurationVersion: '1',
        status: 'SYNTHETIC_TECHNICAL_FIXTURE',
        cues: { 'KC-01': [], 'KC-02': [], 'KC-03': [], 'KC-04': [], 'KC-05': [] },
      },
      unresolved: [
        { field: 'masteryThreshold', decisionId: 'BKT-003', note: 'test' },
        { field: 'independentConfirmation', decisionId: 'BKT-003', note: 'test' },
        { field: 'observationPolicy', decisionId: 'BKT-001', note: 'test' },
        { field: 'scaffoldPolicy', decisionId: 'BKT-004', note: 'test' },
      ],
    };
    envelope.payloadSha256 = createHash('sha256')
      .update(canonicalJson(envelope.payload), 'utf8')
      .digest('hex');
    writeFileSync(path, JSON.stringify(envelope));
    const app = createApp({ dataDirectory: directory, enableDevelopmentIdentity: true });
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    expect(lesson.currentStep?.support).toMatchObject({
      mode: 'NON_ADAPTIVE',
      scaffoldState: null,
      cueIds: [],
    });
    const submit = submitter(app, lesson.lessonId);
    const helper = lesson.stars.find((s) => !s.belowGeometricHorizon)?.handle as string;
    const answer = (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: helper }))
      .body as StepFeedbackV2;
    expect(answer.trace).toMatchObject({
      mode: 'NON_ADAPTIVE',
      modelDecision: 'NO_MODEL_UPDATE',
      modelReasonCode: 'OBSERVATION_POLICY_UNRESOLVED',
      scaffoldDecision: 'SCAFFOLD_NOT_ADAPTIVE',
      revisionBefore: 0,
      revisionAfter: 0,
    });
  });
});

describe('route eligibility (IMP-018)', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ufuq-data-'));
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it('makes a route ineligible when a required star row is missing (fail closed)', async () => {
    cpSync(join(defaultDataDirectory(), 'synthetic'), join(directory, 'synthetic'), {
      recursive: true,
    });
    // Tampering with a star artifact breaks its payload hash: the whole star artifact is
    // then an INTEGRITY_FAILURE and no lesson can be created.
    const starsPath = join(directory, 'synthetic', 'synthetic-stars-v1.json');
    const stars = JSON.parse(readFileSync(starsPath, 'utf8'));
    stars.payload.stars = stars.payload.stars.filter(
      (s: { starId: string }) => s.starId !== 'synthetic-star-a3',
    );
    writeFileSync(starsPath, JSON.stringify(stars));
    const tampered = createApp({ dataDirectory: directory, enableDevelopmentIdentity: true });
    const response = await createLesson(
      tampered,
      await newLearner(tampered),
      'synthetic-scenario-a',
    );
    expect(response.status).toBe(422);
  });

  it('excludes a route whose required star has no valid direction', () => {
    const content = {
      contentVersion: 't',
      contentScope: 'SYNTHETIC_TECHNICAL_FIXTURE' as const,
      starArtifact: { artifactId: 'x', payloadSha256: 'x' },
      patterns: [],
      directions: [],
      relationships: [],
      scenarios: [],
      learningPath: [],
      routes: [
        {
          stableId: 'r1',
          routeVersion: '1',
          title: 'r1',
          selectionPriority: 1,
          requiredStarIds: ['s1', 's2'],
          walkthrough: [],
          steps: [],
          allowedAlternativeRouteIds: [],
          review: {
            state: 'APPROVED' as const,
            scope: 'SYNTHETIC_TECHNICAL_FIXTURE' as const,
            requiredReviewKinds: [],
            reviewer: 'x',
            decisionDate: 'x',
            decisionReference: 'x',
          },
        },
      ],
    };
    const direction = { horizonClassification: 'NOT_BELOW_GEOMETRIC_HORIZON' } as never;
    const result = evaluateRouteEligibility(
      content,
      new Map([['s1', direction]]),
      'SYNTHETIC_TECHNICAL_FIXTURE',
    );
    expect(result[0]?.eligible).toBe(false);
    expect(result[0]?.reasons).toContain('s2 has no valid direction');
  });
});

describe('sky explorer API (report UC-102)', () => {
  const app = createApp({ enableDevelopmentIdentity: true });
  const sky = (query: string) => request(app).get(`/api/v2/sky?${query}`);
  const synthetic = 'datasetId=synthetic-technical&executionScope=SYNTHETIC_TECHNICAL_FIXTURE';

  it('returns the whole sky with its Arabic culture for a scenario, without any identity', async () => {
    const response = await sky(`${synthetic}&scenarioId=synthetic-scenario-a`);
    expect(response.status).toBe(200);
    const body = response.body as SkyViewV2;
    expect(body.contractVersion).toBe('sky.v2');
    expect(body.stars.count).toBe(413);
    expect(body.stars.ids).toHaveLength(413);
    expect(body.stars.enu).toHaveLength(413 * 3);
    expect(new Set(body.stars.ids).size).toBe(413);
    // One culture only: the IAU constellations are no longer drawn.
    expect(body.culture?.cultureId).toBe('synthetic-arabic-culture');
    expect(body).not.toHaveProperty('cultures');
    const [tree, ring] = body.culture?.figures ?? [];
    expect(tree).toMatchObject({ figureId: 'anwa-synthetic-a', style: 'FIGURE', parentId: null });
    expect(tree?.segments).toHaveLength(3); // an open polyline over four stars
    expect(ring?.segments).toHaveLength(4); // a polyline that returns to its first star
    expect(tree?.notes[0]?.source).toBe('Synthetic technical fixture, synthetic technical fixture');
    expect(tree?.about).toMatch(/^Invented card text/);
    // The synthetic fixture cites only itself; real figures also credit the compilation.
    expect(tree?.references).toEqual([{ title: 'Synthetic technical fixture', detail: null }]);
    expect(body.culture?.lineRule).toMatch(/al-Ajaji.*CC BY-ND 4\.0.*unmodified/);
    expect(body.arabicNames[0]).toMatchObject({
      transliteration: 'Synthetic One',
      labelOnSky: true,
      guidanceTarget: true, // the fixture's invented guidance target, shown in bold
    });
    // No navigation relationship names a synthetic figure.
    expect(body.culture?.figures.map((f) => f.guidance)).toEqual([false, false]);
    // Modern names remain as origin information only.
    expect(body.modernNames[0]).toMatchObject({ name: 'Synthetica', language: 'Synthetic' });
    expect(body.provenance.displayPolicyId).toBe('SKY_DISPLAY_POLICY_V1');
    expect(body.provenance.artifacts.map((a) => a.artifactId)).toContain(
      'synthetic-arabic-sky-culture-v1',
    );
  });

  it('accepts a canonical UTC instant inside the domain and refuses one outside', async () => {
    const inside = await sky(`${synthetic}&utc=2026-06-01T15:00:00Z`);
    expect(inside.status).toBe(200);
    expect(inside.body.scenarioId).toBeNull();
    // Inside leap validity but outside the activated domain (stage 4 after stage 3).
    const outside = await sky(`${synthetic}&utc=2027-01-15T00:00:00Z`);
    expect(outside.status).toBe(422);
    expect(outside.body.error).toBe('TIME_OUTSIDE_SUPPORTED_DOMAIN');
    expect((await sky(`${synthetic}&utc=now`)).status).toBe(422);
  });

  it('validates parameters and fails closed for unapproved real data', async () => {
    expect((await sky(synthetic)).status).toBe(400);
    expect((await sky(`${synthetic}&utc=2026-06-01T15:00:00Z&scenarioId=x`)).status).toBe(400);
    expect((await sky(`${synthetic}&scenarioId=s&extra=1`)).status).toBe(400);
    const strict = await sky(
      'datasetId=profile-v1-umpsa-pekan&executionScope=SCIENTIFIC_PROFILE_V1&scenarioId=scenario-2025-11-15-evening',
    );
    expect(strict.status).toBe(422);
    const preview = await sky(
      'datasetId=profile-v1-umpsa-pekan&executionScope=REVIEW_PREVIEW&scenarioId=scenario-2025-11-15-evening',
    );
    expect(preview.status).toBe(403);
  });

  it('lists the supported domain for the time picker', async () => {
    const list = await request(app).get('/api/v2/datasets');
    const synthetic = list.body.datasets.find(
      (d: { datasetId: string }) => d.datasetId === 'synthetic-technical',
    );
    expect(synthetic.supportedDomain).toEqual({
      earliest: '2026-01-02T00:00:00Z',
      earliestBoundary: 'INCLUSIVE',
      latest: '2026-12-30T00:00:00Z',
      latestBoundary: 'EXCLUSIVE',
    });
  });

  it('gives lessons the full background sky behind opaque handles', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    expect(lesson.stars).toHaveLength(413);
    expect(JSON.stringify(lesson.stars)).not.toMatch(/hip-|synthetic-star-|Synthetica/);
    expect(lesson.stars.some((star) => star.colorIndexBV !== null)).toBe(true);
  });
});

describe('taught walkthrough (report storyboard figure 3-5)', () => {
  const app = createApp({ enableDevelopmentIdentity: true });
  const walk = (change: Record<string, unknown> = {}) =>
    request(app)
      .post('/api/v2/walkthroughs')
      .send({
        contractVersion: V2,
        datasetId: 'synthetic-technical',
        executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
        scenarioId: 'synthetic-scenario-a',
        ...change,
      });

  it('teaches the route frame by frame, ending at the Qibla, with its own handles', async () => {
    const response = await walk();
    expect(response.status).toBe(201);
    const walkthrough = response.body as WalkthroughV2;
    expect(walkthrough.routeTitle).toBe('Synthetic route A');
    expect(walkthrough.frames.map((f) => f.frameId)).toEqual([
      'frame-helper',
      'frame-guide',
      'frame-target',
      'frame-north',
      'frame-qibla',
    ]);
    expect(walkthrough.frames[0]?.overlays.map((o) => o.kind)).toEqual(['PATTERN_OUTLINE']);
    expect(walkthrough.frames[1]?.overlays.map((o) => o.kind)).toEqual([
      'PATTERN_OUTLINE',
      'GUIDE_ARC',
      // The star the guide leads to, named and lit at its end.
      'PATTERN_OUTLINE',
      'FIGURE_HIGHLIGHT',
    ]);
    const qibla = walkthrough.frames[4];
    expect(qibla?.overlays.map((o) => o.kind)).toContain('HORIZON_ARC');
    // The compass ring: on the north and Qibla frames, with the Qibla marked; not on figures.
    expect(walkthrough.frames.map((f) => f.compassRing !== null)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(walkthrough.frames[3]?.compassRing?.qiblaAzimuthRadians).toBeCloseTo(
      (290.5924668827787 * Math.PI) / 180,
      9,
    );
    // The view turns to face the Qibla itself.
    expect(qibla?.focusEnu).toHaveLength(1);
    expect(qibla?.about).toMatch(/the Qibla is \d+° \d\d′ clockwise from True North/);
    expect(JSON.stringify(walkthrough)).not.toMatch(/synthetic-star-|starId/);
    const lesson = (await createLesson(app, await newLearner(app), 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const lessonHandles = new Set(lesson.stars.map((s) => s.handle));
    expect(walkthrough.stars.some((s) => lessonHandles.has(s.handle))).toBe(false);
  });

  it('validates the request and needs no learner identity', async () => {
    expect((await walk({ extra: 1 })).status).toBe(400);
    expect((await walk({ scenarioId: 'nope' })).status).toBe(404);
    const anonymous = await request(createApp()).post('/api/v2/walkthroughs').send({
      contractVersion: V2,
      datasetId: 'synthetic-technical',
      executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
      scenarioId: 'synthetic-scenario-a',
    });
    expect(anonymous.status).toBe(201);
  });
});

describe('report-based adaptive cues on the sky culture', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ufuq-report-cues-'));
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it('assesses with figure lines but no names, then without lines once mastery is high', async () => {
    cpSync(join(defaultDataDirectory(), 'synthetic'), join(directory, 'synthetic'), {
      recursive: true,
    });
    const path = join(directory, 'synthetic', 'synthetic-learning-configuration-v1.json');
    const envelope = JSON.parse(readFileSync(path, 'utf8'));
    const real = JSON.parse(
      readFileSync(join(defaultDataDirectory(), 'learning-configuration-v1.json'), 'utf8'),
    );
    envelope.payload = { ...real.payload, configurationScope: 'SYNTHETIC_TECHNICAL_FIXTURE' };
    envelope.payloadSha256 = createHash('sha256')
      .update(canonicalJson(envelope.payload), 'utf8')
      .digest('hex');
    writeFileSync(path, JSON.stringify(envelope));
    const app = createApp({ dataDirectory: directory, enableDevelopmentIdentity: true });
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    // Report figure 3-6: a new learner (P(L0) = 0.2) starts with lines and no names.
    expect(lesson.currentStep?.support).toMatchObject({
      scaffoldState: 'FADING',
      cueIds: ['FIGURE_LINES'],
    });
    expect(overlay(lesson.currentStep, 'FIGURE_LINES')?.segments.length).toBeGreaterThan(0);
    expect(overlay(lesson.currentStep, 'FIGURE_NAMES')).toBeUndefined();
    expect(lesson.currentStep?.hideCardinalLabels).toBe(true);

    const submit = submitter(app, lesson.lessonId);
    const wrongStar = lesson.stars.find((s) => !s.belowGeometricHorizon)?.handle as string;
    const wrong = (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: wrongStar }))
      .body as StepFeedbackV2;
    if (wrong.result === 'INCORRECT') {
      // UC-103 A1: an incorrect answer below the threshold restores full guidance.
      expect(wrong.trace).toMatchObject({
        modelDecision: 'OBSERVATION',
        scaffoldFrom: 'FADING',
        scaffoldTo: 'GUIDED',
        scaffoldReasonCode: 'RESTORE_GUIDANCE_BELOW_THRESHOLD',
      });
      // Never the names or the yellow target outline: only the figure lines.
      expect(wrong.nextStep?.support.cueIds).toEqual(['FIGURE_LINES']);
      expect(overlay(wrong.nextStep ?? null, 'FIGURE_NAMES')).toBeUndefined();
      expect(overlay(wrong.nextStep ?? null, 'PATTERN_OUTLINE')).toBeUndefined();
      // Another try at the same question is recorded but is not new evidence (IMP-033).
      const again = (await submit('step-1', { kind: 'STAR_SELECTION', starHandle: wrongStar }))
        .body as StepFeedbackV2;
      expect(again.trace).toMatchObject({
        modelDecision: 'NO_MODEL_UPDATE',
        observationReasonCode: 'RETRY_NOT_INDEPENDENT_EVIDENCE',
        masteryAfter: wrong.trace?.masteryAfter,
      });
    }
  });
});

describe('pointing the circle at the answer (owner request 2026-11-15)', () => {
  const app = createApp({ enableDevelopmentIdentity: true });

  /** The circle placed `offsetDegrees` above the direction of a star, at a field of view. */
  async function pointNear(offsetDegrees: number, fovDegrees: number) {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const helper = outlineMembers(lesson.currentStep)[0] as string;
    const enu = lesson.stars.find((s) => s.handle === helper)?.enu as readonly number[];
    return request(app)
      .post(`/api/v2/lessons/${lesson.lessonId}/steps/step-1/responses`)
      .send({
        contractVersion: V2,
        answer: {
          kind: 'SKY_POINT',
          azimuthRadians: Math.atan2(enu[0] as number, enu[1] as number),
          altitudeRadians: Math.asin(enu[2] as number) + (offsetDegrees * Math.PI) / 180,
          fovRadians: (fovDegrees * Math.PI) / 180,
        },
      });
  }

  it('is correct inside the circle (4% of the field) and incorrect outside it', async () => {
    // At a 60 degree field the circle's radius is 2.4 degrees.
    const inside = (await pointNear(2, 60)).body as StepFeedbackV2;
    expect(inside.result).toBe('CORRECT');
    expect(inside.feedback).not.toMatch(/°|degree/);
    const outside = (await pointNear(3, 60)).body as StepFeedbackV2;
    expect(outside.result).toBe('INCORRECT');
    // The hint says which way to look, in words.
    expect(outside.feedback).toMatch(/Look (well )?(to the|higher|lower)|You are very close/);
    expect(outside.feedback).not.toMatch(/°|degree/);
    // Zoomed in to 20 degrees the circle is 0.8 degrees: 2 degrees off is now wrong.
    expect(((await pointNear(2, 20)).body as StepFeedbackV2).result).toBe('INCORRECT');
    expect(((await pointNear(0.5, 20)).body as StepFeedbackV2).result).toBe('CORRECT');
  });

  it('cannot widen the circle by reporting a huge field of view', async () => {
    // The field is clamped to 120 degrees, so the circle never exceeds 4.8 degrees.
    expect(((await pointNear(6, 360)).body as StepFeedbackV2).result).toBe('INCORRECT');
  });

  it('rejects malformed points and the old list answer', async () => {
    const learner = await newLearner(app);
    const lesson = (await createLesson(app, learner, 'synthetic-scenario-a'))
      .body as LessonSessionV2;
    const send = (answer: unknown) =>
      request(app)
        .post(`/api/v2/lessons/${lesson.lessonId}/steps/step-1/responses`)
        .send({ contractVersion: V2, answer });
    expect((await send({ kind: 'SKY_POINT', azimuthRadians: 0, altitudeRadians: 0 })).status).toBe(
      400,
    );
    expect(
      (
        await send({
          kind: 'SKY_POINT',
          azimuthRadians: 0,
          altitudeRadians: 2,
          fovRadians: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send({
          kind: 'SKY_POINT',
          azimuthRadians: 0,
          altitudeRadians: 0,
          fovRadians: 1,
          correct: true,
        })
      ).status,
    ).toBe(400);
    expect((await send({ kind: 'STAR_SELECTION', starHandle: 'x' })).status).toBe(400);
  });
});

describe('learning path (docs/LEARNING_PATH.md)', () => {
  const app = createApp({ enableDevelopmentIdentity: true });
  const walk = (change: Record<string, unknown> = {}) =>
    request(app)
      .post('/api/v2/walkthroughs')
      .send({
        contractVersion: V2,
        datasetId: 'synthetic-technical',
        executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
        scenarioId: 'synthetic-scenario-a',
        ...change,
      });

  it('lists the phases with their ring skills and scenarios', async () => {
    const response = await request(app).get('/api/v2/datasets');
    const synthetic = response.body.datasets.find(
      (d: { datasetId: string }) => d.datasetId === 'synthetic-technical',
    );
    expect(synthetic.learningPath.map((p: { phaseId: string }) => p.phaseId)).toEqual([
      'synthetic-phase-1',
      'synthetic-phase-2',
    ]);
    expect(synthetic.learningPath[0]).toMatchObject({
      order: 1,
      // One ring segment per skill the phase's route assesses, each with a learner-facing name.
      ringSkillIds: ['KC-02', 'KC-03', 'KC-04', 'KC-05'],
      scenarioIds: ['synthetic-scenario-a'],
    });
    expect(synthetic.skillLabels).toMatchObject({ 'KC-02': 'Synthetic skill 2' });
    // Route ids stay on the server.
    expect(JSON.stringify(synthetic.learningPath)).not.toMatch(/routeIds|synthetic-route/);
  });

  it('uses only the phase routes, and refuses an unknown or malformed phase', async () => {
    const phase = await walk({ phaseId: 'synthetic-phase-1' });
    expect(phase.status).toBe(201);
    expect((phase.body as WalkthroughV2).routeTitle).toBe('Synthetic route A');
    expect((phase.body as WalkthroughV2).observerLatitudeDegrees).toEqual(expect.any(Number));
    expect((await walk({ phaseId: 'phase-none' })).status).toBe(404);
    expect((await walk({ phaseId: 'not an id!' })).status).toBe(400);
    const learner = await newLearner(app);
    const lesson = await createLesson(app, learner, 'synthetic-scenario-a', {
      phaseId: 'synthetic-phase-1',
    });
    expect(lesson.status).toBe(201);
    expect(
      (await createLesson(app, learner, 'synthetic-scenario-a', { phaseId: 'x-y' })).status,
    ).toBe(404);
  });

  it('gives every still frame motion null', async () => {
    const walkthrough = (await walk()).body as WalkthroughV2;
    expect(walkthrough.frames.every((f) => f.motion === null)).toBe(true);
  });

  it('draws away from the example and avoids the last issue, including concurrent starts', async () => {
    const learner = await newLearner(app);
    const example = 'synthetic-scenario-a';
    const issue = () => createLesson(app, learner, example, { varyScenario: true });
    const first = await issue();
    expect(first.status, first.body.detail).toBe(201);
    expect(first.body.scenario.scenarioId).toBe('synthetic-scenario-b');
    const pair = await Promise.all([issue(), issue()]);
    expect(pair.map((r) => r.body.scenario.scenarioId).sort()).toEqual([
      example,
      'synthetic-scenario-b',
    ]);
    const single = await createLesson(app, learner, example, {
      phaseId: 'synthetic-phase-1',
      varyScenario: true,
    });
    expect(single.body.scenario.scenarioId).toBe(example);
    expect((await createLesson(app, learner, example, { varyScenario: 'yes' })).status).toBe(400);
  });

  // The real sky needs the local IERS Bulletin B extract (ignored, data/generated/local-only).
  const realAvailable = existsSync(
    join(defaultDataDirectory(), 'local-only', 'eop-bulletinb-453-461-v1.json'),
  );
  const preview = createApp({ enableDevelopmentIdentity: true, enableReviewPreview: true });
  const realWalk = (scenarioId: string, phaseId: string) =>
    request(preview).post('/api/v2/walkthroughs').send({
      contractVersion: V2,
      datasetId: 'profile-v1-umpsa-pekan',
      executionScope: 'REVIEW_PREVIEW',
      scenarioId,
      phaseId,
    });

  it.skipIf(!realAvailable)(
    'phase 1 turns the sky, teaches without questions, and completes without scoring KC-03',
    async () => {
      const response = await realWalk('scenario-2025-12-15-evening', 'phase-1-turning-sky');
      expect(response.status).toBe(201);
      const walkthrough = response.body as WalkthroughV2;
      expect(walkthrough.hasAssessment).toBe(false);
      expect(walkthrough.phaseKind).toBe('ORIENTATION');
      expect(walkthrough.compareScenario?.scenarioId).toBe('scenario-2025-09-10-evening');
      expect(walkthrough.frames.map((f) => f.motion?.kind ?? null)).toEqual([
        'RISING_EAST',
        'SETTING_WEST',
        'GLOBE_TURNING',
        'POLE_TURNING',
        null,
      ]);
      for (const item of walkthrough.frames) {
        expect(item).not.toHaveProperty('predict');
        expect(item.instruction).not.toContain('?');
      }
      expect(walkthrough.observerLatitudeDegrees).toBeCloseTo(3.5, 0);
      // The globe looks at the celestial pole: altitude equal to the latitude.
      const pole = walkthrough.frames[2]?.focusEnu[0] as readonly number[];
      expect((Math.asin(pole[2] as number) * 180) / Math.PI).toBeCloseTo(
        walkthrough.observerLatitudeDegrees,
        3,
      );
      const text = walkthrough.frames.map((f) => f.instruction).join(' ');
      expect(text).not.toMatch(/\{\w+\}/);
      // Heights are a share of the sky, never by hand or in degrees (owner requests 2026-12-27).
      expect(text).toMatch(/In [^.]+ al-Jady is (almost on|low, just above) the horizon/);
      expect(text).not.toMatch(/°|degree|fist|finger/);

      // Phase 1 has no scored assessment and records orientation completion idempotently.
      const learner = await newLearner(preview);
      const refused = await createLesson(preview, learner, 'scenario-2025-12-15-evening', {
        datasetId: 'profile-v1-umpsa-pekan',
        phaseId: 'phase-1-turning-sky',
        executionScope: 'REVIEW_PREVIEW',
      });
      expect(refused.status).toBe(422);
      expect(refused.body.error).toBe('ORIENTATION_PHASE_NO_ASSESSMENT');
      const done = await request(preview)
        .post('/api/v2/phases/phase-1-turning-sky/complete')
        .send({ learnerId: learner });
      expect(done.status).toBe(200);
      expect(done.body.completedPhaseIds).toContain('phase-1-turning-sky');
    },
  );

  it.skipIf(!realAvailable)(
    'a miss at facing north also lowers al-Jady, which this phase builds on but does not ask (IMP-033)',
    async () => {
      const learner = await newLearner(preview);
      const north = async (azimuthRadians: number) => {
        const lesson = (
          await createLesson(preview, learner, 'scenario-2025-12-15-evening', {
            datasetId: 'profile-v1-umpsa-pekan',
            phaseId: 'phase-4-true-north',
            executionScope: 'REVIEW_PREVIEW',
          })
        ).body as LessonSessionV2;
        const step = lesson.currentStep!;
        const submit = submitter(preview, lesson.lessonId);
        const answer = (azimuth: number) =>
          submit(step.stepId, { kind: 'DIRECTION', azimuthRadians: azimuth });
        return {
          support: step.support.scaffoldState,
          first: (await answer(azimuthRadians)).body as StepFeedbackV2,
          answer,
        };
      };
      expect((await north(0)).first.trace?.prerequisite).toBeNull();
      const missed = await north(2);
      expect(missed.support).toBe('INDEPENDENT');
      const basis = missed.first.trace?.prerequisite;
      expect(basis).toMatchObject({ knowledgeComponentId: 'KC-03', revisionAfter: 1 });
      expect(basis!.masteryAfter).toBeLessThan(basis!.masteryBefore);
      // The second try changes neither skill.
      const retry = (await missed.answer(0)).body as StepFeedbackV2;
      expect(retry.trace).toMatchObject({ modelDecision: 'NO_MODEL_UPDATE', prerequisite: null });

      // In the Qibla phase north is asked first, so a missed Qibla lowers only itself.
      const lesson = (
        await createLesson(preview, learner, 'scenario-2025-12-15-evening', {
          datasetId: 'profile-v1-umpsa-pekan',
          phaseId: 'phase-5-qibla',
          executionScope: 'REVIEW_PREVIEW',
        })
      ).body as LessonSessionV2;
      const submit = submitter(preview, lesson.lessonId);
      const faced = await submit(lesson.currentStep!.stepId, {
        kind: 'DIRECTION',
        azimuthRadians: 0,
      });
      const qiblaStep = (faced.body as StepFeedbackV2).nextStep!;
      expect(qiblaStep.support.cueIds).not.toContain('CARDINAL_MARKS');
      const turned = await submit(qiblaStep.stepId, { kind: 'DIRECTION', azimuthRadians: 1 });
      expect((turned.body as StepFeedbackV2).trace).toMatchObject({
        knowledgeComponentId: 'KC-05',
        responseStatus: 'SCORED_INCORRECT',
        prerequisite: null,
      });
    },
    30_000,
  );

  it.skipIf(!realAvailable)(
    'phases 2 and 3 teach one straight guide each, then show it turning with its figure along its nightly path, and restrict eligible nights',
    async () => {
      const banat = await realWalk('scenario-2026-04-15-night', 'phase-2-banat-nash');
      expect(banat.status).toBe(201);
      const banatWalk = banat.body as WalkthroughV2;
      // The guide is learnt on a still sky first, then watched as the sky turns.
      const [banatFigure, banatFront, banatGuide, banatTurning] = banatWalk.frames;
      expect(banatFigure?.frameId).toBe('frame-banat-nash-al-kubra');
      // The whole box is lit, and the two stars the guide starts from are ringed.
      expect(banatFigure?.overlays.some((o) => o.kind === 'FIGURE_HIGHLIGHT')).toBe(true);
      expect(banatFront?.overlays.filter((o) => o.kind === 'STAR_CALLOUT')).toHaveLength(2);
      expect(banatGuide?.motion).toBeNull();
      expect(banatTurning?.motion?.kind).toBe('POLE_TURNING');
      expect(banatTurning?.overlays.some((o) => o.kind === 'GUIDE_RAY')).toBe(true);
      // At Pekan the bier is not circumpolar: it rises in the north-east quarter and sets in
      // the north-west, and the frame says so from its own nightly path.
      const banatPath = banatTurning?.overlays.find((o) => o.kind === 'DAILY_PATH');
      const rises =
        banatPath && 'risingAzimuthRadians' in banatPath ? banatPath.risingAzimuthRadians : null;
      const sets =
        banatPath && 'settingAzimuthRadians' in banatPath ? banatPath.settingAzimuthRadians : null;
      expect((rises ?? 0) * (180 / Math.PI)).toBeGreaterThan(20);
      expect((rises ?? 0) * (180 / Math.PI)).toBeLessThan(40);
      expect(((rises ?? 0) + (sets ?? 0)) * (180 / Math.PI)).toBeCloseTo(360, 0);
      expect(banatTurning?.instruction).toMatch(
        /rises in the north-east, is highest due north, about a third of the way up the sky, and sets in the north-west\. That takes about 1[23] hours/,
      );
      expect(banatGuide?.title.text).toBe('From Banāt Naʿsh to al-Jady');
      const ray = banatGuide?.overlays.find((o) => o.kind === 'GUIDE_RAY');
      expect(ray).toMatchObject({ extensionRatio: 5.3 });
      expect(ray).not.toHaveProperty('stepMarks');
      // The figure was named in its own frame; the guide frame's outline carries no name.
      const outline = banatGuide?.overlays.find((o) => o.kind === 'PATTERN_OUTLINE');
      expect(outline && 'labels' in outline ? outline.labels : null).toEqual([]);
      expect(banatGuide?.layerNote).toBeNull();

      const kursi = await realWalk('scenario-2025-12-15-evening', 'phase-3-dhat-al-kursi');
      expect(kursi.status).toBe(201);
      const kursiWalk = kursi.body as WalkthroughV2;
      expect(kursiWalk.routeTitle).toMatch(/Dhāt al-Kursī/);
      expect(kursiWalk.frames[0]?.frameId).toBe('frame-dhat-al-kursi');
      const convergence = kursiWalk.frames[1]?.overlays.find((o) => o.kind === 'GUIDE_CONVERGENCE');
      expect(convergence).toMatchObject({ extensionRatio: 5 });
      expect(convergence && 'strokes' in convergence ? convergence.strokes.length : 0).toBe(2);
      // Only the five bright stars of the zigzag and al-Jady: no faint stepping stone.
      const text = kursiWalk.frames.map((f) => `${f.instruction} ${f.about ?? ''}`).join(' ');
      expect(text).not.toMatch(/Cephei|al-Rāʿī|§/);

      // Banāt Naʿsh is below the horizon in December evenings: its phase cannot run then.
      expect((await realWalk('scenario-2025-12-15-evening', 'phase-2-banat-nash')).status).toBe(
        422,
      );
      const qibla = await realWalk('scenario-2025-12-15-evening', 'phase-5-qibla');
      expect(qibla.status).toBe(201);
      const qiblaText = (qibla.body as WalkthroughV2).frames.map((f) => f.instruction).join(' ');
      // Quarter turns, arms and halves instead of an angle nobody can measure outdoors.
      expect(qiblaText).toContain('halfway between west and north-west');
      expect(qiblaText).toContain('to the right of west');
      expect(qiblaText).not.toMatch(/°|degree/);
      const four = await realWalk('scenario-2025-12-15-evening', 'phase-4-true-north');
      const fourWalk = four.body as WalkthroughV2;
      const ring = fourWalk.frames.find((f) => f.frameId === 'frame-four-directions');
      expect(ring?.compassRing).toEqual({ qiblaAzimuthRadians: null });
      // The backups are still pictures, each turned to the hour it describes: the learner
      // tells east from west by the orange and blue stars beside al-Naẓm, not by motion.
      const frameOf = (id: string) => fourWalk.frames.find((f) => f.frameId === id);
      const east = frameOf('frame-nazm-east');
      const west = frameOf('frame-nazm-west');
      for (const pose of [frameOf('frame-nazm'), east, west]) {
        expect(pose?.motion).toBeNull();
        // The sky may be turned either way, and leaves the row low but clear of the horizon.
        expect(pose?.startTurnRadians).toEqual(expect.any(Number));
        for (const star of pose?.focusEnu.slice(0, 3) ?? []) {
          expect(star[2]).toBeGreaterThan(Math.sin((5 * Math.PI) / 180));
          expect(star[2]).toBeLessThan(Math.sin((20 * Math.PI) / 180));
        }
        expect(pose?.overlays.some((o) => o.kind === 'FIGURE_HIGHLIGHT')).toBe(true);
        expect(pose?.overlays.filter((o) => o.kind === 'STAR_CALLOUT')).toHaveLength(2);
      }
      expect(east?.instruction).toContain('The orange star is to the left of the row');
      expect(east?.instruction).toContain('north is a quarter turn to your left');
      expect(west?.instruction).toContain('the orange star is to the right of the row');
      expect(west?.instruction).toContain('north is a quarter turn to your right');
      for (const f of [east, west])
        expect(f?.overlays.some((o) => o.kind === 'VERTICAL_TO_HORIZON')).toBe(true);
      // Each still backup is followed by the same figure moving across the sky.
      const order = fourWalk.frames.map((f) => f.frameId);
      expect(order.indexOf('frame-nazm-moving')).toBe(order.indexOf('frame-nazm-west') + 1);
      expect(order.indexOf('frame-shamarikh-moving')).toBe(
        order.indexOf('frame-shamarikh-south') + 1,
      );
      expect(order.indexOf('frame-suhayl-moving')).toBe(order.indexOf('frame-suhayl') + 1);
      const cross = frameOf('frame-shamarikh-south');
      expect(cross?.overlays.some((o) => o.kind === 'GUIDE_RAY')).toBe(true);
      expect(cross?.overlays.filter((o) => o.kind === 'STAR_CALLOUT')).toHaveLength(4);
      expect(
        frameOf('frame-suhayl')?.overlays.filter((o) => o.kind === 'STAR_CALLOUT'),
      ).toHaveLength(2);
    },
    30_000,
  );

  it.skipIf(!realAvailable)(
    'accepts a figure on its lines, and masters a skill only after an answer without help (IMP-032)',
    async () => {
      const learner = await newLearner(preview);
      const round = async (phaseId: string, scenario: string) => {
        const lesson = (
          await createLesson(preview, learner, scenario, {
            datasetId: 'profile-v1-umpsa-pekan',
            phaseId,
            executionScope: 'REVIEW_PREVIEW',
          })
        ).body as LessonSessionV2;
        const enuOf = new Map(lesson.stars.map((s) => [s.handle, s.enu]));
        const point = (handles: readonly string[]) => {
          const sum = [0, 1, 2].map((k) =>
            handles.reduce((t, h) => t + (enuOf.get(h)?.[k] as number), 0),
          ) as [number, number, number];
          return {
            kind: 'SKY_POINT',
            azimuthRadians: (Math.atan2(sum[0], sum[1]) + 2 * Math.PI) % (2 * Math.PI),
            altitudeRadians: Math.atan2(sum[2], Math.hypot(sum[0], sum[1])),
            fovRadians: 0.5,
          };
        };
        const go = submitter(preview, lesson.lessonId);
        return { lesson, point, go };
      };
      const night = 'scenario-2026-04-15-night';
      // The answers are learnt from another learner's lesson: handles differ, places do not.
      const scout = await round('phase-2-banat-nash', night);
      const lines = overlay(scout.lesson.currentStep as LessonStepPromptV2, 'FIGURE_LINES');
      expect(lines?.segments.length).toBeGreaterThan(0);
      let shown: StepFeedbackV2 | undefined;
      const away = {
        kind: 'SKY_POINT',
        azimuthRadians: 3.1,
        altitudeRadians: 0.4,
        fovRadians: 0.5,
      };
      const other = await newLearner(preview);
      const tutor = (
        await createLesson(preview, other, night, {
          datasetId: 'profile-v1-umpsa-pekan',
          phaseId: 'phase-2-banat-nash',
          executionScope: 'REVIEW_PREVIEW',
        })
      ).body as LessonSessionV2;
      for (let miss = 0; miss < 6 && !shown?.revealed; miss += 1)
        shown = (await submitter(preview, tutor.lessonId)('step-1-find-helper', away)).body;
      const figure = shown?.overlays.find((o) => o.kind === 'FIGURE_HIGHLIGHT');
      if (figure?.kind !== 'FIGURE_HIGHLIGHT') throw new Error('no answer was shown');
      const place = new Map(tutor.stars.map((s) => [s.handle, JSON.stringify(s.enu)]));
      const longest = [...figure.segments].sort((a, b) => {
        const gap = ([p, q]: readonly [string, string]) => {
          const [u, v] = [p, q].map((h) => JSON.parse(place.get(h) as string) as number[]);
          return Math.hypot(...(u as number[]).map((x, k) => x - (v?.[k] as number)));
        };
        return gap(b) - gap(a);
      })[0] as readonly [string, string];

      const find = (lesson: LessonSessionV2, handle: string) =>
        lesson.stars.find((s) => JSON.stringify(s.enu) === place.get(handle))?.handle as string;
      // Halfway along the longest line, with no star inside the circle.
      const onLine = (r: typeof scout) => r.point(longest.map((h) => find(r.lesson, h)));
      const first = (await scout.go('step-1-find-helper', onLine(scout))).body as StepFeedbackV2;
      expect(first.result).toBe('CORRECT');
      expect(first).not.toHaveProperty('acceptedStarHandle');
      expect(first.trace).toMatchObject({ mastered: false, nextWithoutHelp: true });

      // The next lesson asks the same skill with nothing drawn; passing it masters the skill.
      const again = await round('phase-2-banat-nash', night);
      expect(again.lesson.currentStep?.support).toMatchObject({
        scaffoldState: 'INDEPENDENT',
        cueIds: [],
      });
      expect(again.lesson.currentStep?.overlays).toEqual([]);
      const passed = (await again.go('step-1-find-helper', onLine(again))).body as StepFeedbackV2;
      expect(passed.trace).toMatchObject({ responseStatus: 'SCORED_CORRECT', mastered: true });
      // Another learner's skill, and the next skill of this one, are not affected.
      expect(passed.nextStep?.support.scaffoldState).toBe('FADING');
    },
    30_000,
  );

  it.skipIf(!realAvailable)(
    'checks the complete LST-spaced real phase/night matrix against each issued geometric sky',
    async () => {
      const list = await request(preview).get('/api/v2/datasets');
      const dataset = (list.body as import('@ufuq/contracts').DatasetListResponseV2).datasets.find(
        (d) => d.datasetId === 'profile-v1-umpsa-pekan',
      )!;
      expect(dataset.learningPath.map((p) => p.scenarioIds.length)).toEqual([10, 5, 5, 10, 10, 10]);

      // Verify every helper bank (Phase 2 and Phase 3) has >= 1.5 h LST separation between nights.
      const utcById = new Map(dataset.scenarios.map((s) => [s.scenarioId, s.utc]));
      const lstHours = (utc: string) => {
        const jd = Date.parse(utc) / 86400000 + 2440587.5;
        const gmst = (18.697374558 + 24.06570982441908 * (jd - 2451545.0)) % 24;
        return (((gmst + 103.4273953 / 15) % 24) + 24) % 24;
      };
      for (const order of [2, 3]) {
        const phase = dataset.learningPath.find((p) => p.order === order)!;
        const lsts = phase.scenarioIds.map((id) => lstHours(utcById.get(id)!));
        for (let i = 0; i < lsts.length; i += 1) {
          for (let j = i + 1; j < lsts.length; j += 1) {
            const raw = Math.abs(lsts[i]! - lsts[j]!);
            const diff = Math.min(raw, 24 - raw);
            expect(diff, `Phase ${order} nights ${i}/${j}`).toBeGreaterThanOrEqual(1.5);
          }
        }
      }

      const learner = await newLearner(preview);
      for (const phase of dataset.learningPath) {
        for (const night of phase.scenarioIds) {
          const response = await realWalk(night, phase.phaseId);
          expect(response.status, night).toBe(201);
          const walk = response.body as WalkthroughV2;
          const heights = new Map(walk.stars.map((star) => [star.handle, star.enu[2]]));
          expect(walk.frames.length).toBeGreaterThan(1);
          for (const f of walk.frames) {
            expect(f.instruction).not.toMatch(/\{\w+\}/);
            expect(f.instruction).not.toContain('?');
            expect(f).not.toHaveProperty('predict');
            for (const h of f.focusHandles)
              expect(heights.get(h), `${night} ${f.frameId}`).toBeGreaterThan(0);
          }
          const frames = walk.frames.map((f) => f.frameId);
          // Each helper phase shows the figure, its guide, the figure turning with its guide,
          // then al-Jady, on every one of its nights (no landmark that may be missing).
          if (phase.order === 2)
            expect(frames).toEqual([
              'frame-banat-nash-al-kubra',
              'frame-front-stars',
              'frame-guide-to-jady',
              'frame-banat-turning',
            ]);
          if (phase.order === 3)
            expect(frames).toEqual([
              'frame-dhat-al-kursi',
              'frame-guide-to-jady',
              'frame-kursi-turning',
              'frame-two-helpers',
            ]);
          if (phase.order === 4) {
            // The backups are shown at the hour they describe, so on every night, up or not.
            expect(frames).toEqual([
              'frame-true-north',
              'frame-four-directions',
              'frame-nazm',
              'frame-nazm-east',
              'frame-nazm-west',
              'frame-nazm-moving',
              'frame-shamarikh-south',
              'frame-shamarikh-moving',
              'frame-suhayl',
              'frame-suhayl-moving',
            ]);
            for (const f of walk.frames.slice(2)) {
              expect(f.startTurnRadians, `${night} ${f.frameId}`).toEqual(expect.any(Number));
              if (f.frameId.endsWith('-moving')) {
                expect(f.motion?.kind, `${night} ${f.frameId}`).toBe('FIGURE_ACROSS');
                continue;
              }
              expect(f.motion, `${night} ${f.frameId}`).toBeNull();
            }
          }
          if (phase.order === 6) {
            const assessed = await createLesson(preview, learner, night, {
              datasetId: dataset.datasetId,
              phaseId: phase.phaseId,
              executionScope: 'REVIEW_PREVIEW',
            });
            expect(assessed.status).toBe(201);
            expect(assessed.body.routeTitle).toBe('The whole way');
            expect(assessed.body.currentStep.prompt).toMatch(
              /^(Both helpers|Only one of the two helpers)/,
            );
            expect(frames[0]).toBe(
              assessed.body.currentStep.knowledgeComponentId === 'KC-01'
                ? 'frame-banat-nash-al-kubra'
                : 'frame-dhat-al-kursi',
            );
          }
        }
      }
    },
    90_000,
  );
});
