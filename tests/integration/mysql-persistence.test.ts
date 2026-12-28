// Phase 4 integration suite (IMP-015): real MySQL 8.4, never a mock, for every
// transaction claim. It needs UFUQ_TEST_MYSQL_URL pointing at a dedicated database whose
// name ends in "_test" (locally: `npm run db:local -- url test`); without it the suite
// fails instead of passing silently. It drops and recreates that database's tables.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AccountService } from '../../apps/api/src/accounts/account-service.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../apps/api/src/accounts/demo-accounts.js';
import { MySqlAccountStore } from '../../apps/api/src/accounts/account-store.js';
import { MySqlReportStore } from '../../apps/api/src/accounts/reports.js';
import { createApp } from '../../apps/api/src/app.js';
import {
  createPool,
  migrate,
  type Pool,
  type RowDataPacket,
} from '../../apps/api/src/persistence/mysql.js';
import { MySqlLearnerStore } from '../../apps/api/src/persistence/mysql-learner-store.js';
import type { StoredAttempt } from '../../apps/api/src/learners/learner-store.js';
import {
  KNOWLEDGE_COMPONENT_IDS,
  type LearnerModelState,
  type LearningConfigurationPayload,
} from '@ufuq/tutoring-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const url = process.env.UFUQ_TEST_MYSQL_URL;
if (!url) throw new Error('UFUQ_TEST_MYSQL_URL is required for the integration suite.');
if (!/\/[A-Za-z0-9_]+_test(\?|$)/.test(url))
  throw new Error('UFUQ_TEST_MYSQL_URL must name a dedicated *_test database.');

const TABLES = [
  'phase_completion',
  'assessment_attempt',
  'assessment_session',
  'bkt_mastery_state',
  'auth_session',
  'system_log',
  'cognitive_skill',
  'app_user',
  'schema_migration',
];
const configuration = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '../../data/generated/learning-configuration-v1.json'),
    'utf8',
  ),
).payload as LearningConfigurationPayload;
const CHAIN = 'a'.repeat(64);

let pool: Pool;

beforeAll(async () => {
  pool = createPool(url);
  for (const table of TABLES) await pool.query(`DROP TABLE IF EXISTS ${table}`);
  expect(await migrate(pool)).toEqual([1, 2, 3]);
});

afterAll(async () => {
  await pool.end();
});

const attemptOf = (lessonId: string, before: number, after: number): StoredAttempt => ({
  knowledgeComponentId: 'KC-02',
  mode: 'ADAPTIVE',
  responseStatus: 'SCORED_CORRECT',
  attemptKind: 'FIRST_ATTEMPT',
  observationDecision: 'OBSERVATION_FROM_SCORE',
  observationReasonCode: 'TEST',
  modelDecision: 'OBSERVATION',
  modelReasonCode: 'TEST',
  masteryBefore: before,
  masteryAfter: after,
  revisionBefore: 0,
  revisionAfter: 1,
  scaffoldDecision: 'SCAFFOLD_UNCHANGED',
  scaffoldFrom: 'FADING',
  scaffoldTo: 'FADING',
  scaffoldReasonCode: 'TEST',
  masteryThresholdStatus: 'BELOW_THRESHOLD',
  independentConfirmationStatus: 'NOT_INDEPENDENTLY_CONFIRMED',
  mastered: false,
  nextWithoutHelp: true,
  prerequisite: null,
  lessonId,
  stepId: 'step-1',
  datasetId: 'test',
  cueSnapshotId: 'cues-test',
  issuedCueIds: ['FIGURE_LINES'],
  clientTelemetry: null,
  userAnswer: 'handle h-test',
  timeTakenSeconds: 3,
  hintsShown: true,
  attemptedAt: new Date().toISOString(),
});

describe('schema (report data design, figure 3-9)', () => {
  it('migrates once and holds every report table plus sessions and migrations', async () => {
    expect(await migrate(pool)).toEqual([]);
    const [rows] = await pool.query<(RowDataPacket & { TABLE_NAME: string; ENGINE: string })[]>(
      `SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME`,
    );
    expect(rows.map((row) => row.TABLE_NAME).sort()).toEqual([...TABLES].sort());
    expect(new Set(rows.map((row) => row.ENGINE))).toEqual(new Set(['InnoDB']));
    const [skills] = await pool.query<(RowDataPacket & { kc_code: string })[]>(
      'SELECT kc_code FROM cognitive_skill ORDER BY skill_id',
    );
    expect(skills.map((row) => row.kc_code)).toEqual([...KNOWLEDGE_COMPONENT_IDS]);
  });
});

describe('accounts (UC-101)', () => {
  it('registers, rejects a duplicate, signs in and locks after five failures', async () => {
    let now = new Date('2026-11-15T00:00:00Z');
    const service = new AccountService(new MySqlAccountStore(pool), () => now);
    const user = await service.register({
      name: 'Test Learner',
      email: 'lock@example.test',
      password: 'correct horse battery',
    });
    await expect(
      service.register({ name: 'Again', email: 'lock@example.test', password: 'another one!' }),
    ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
    const login = await service.login({
      email: 'lock@example.test',
      password: 'correct horse battery',
    });
    expect((await service.userForToken(login.token))?.userId).toBe(user.userId);
    for (let i = 0; i < 5; i += 1)
      await expect(
        service.login({ email: 'lock@example.test', password: 'wrong password' }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(
      service.login({ email: 'lock@example.test', password: 'correct horse battery' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED' });
    now = new Date(now.getTime() + 16 * 60_000);
    await expect(
      service.login({ email: 'lock@example.test', password: 'correct horse battery' }),
    ).resolves.toBeTruthy();
    const [stored] = await pool.query<(RowDataPacket & { password_hash: string })[]>(
      'SELECT password_hash FROM app_user WHERE user_id = ?',
      [user.userId],
    );
    expect(stored[0]?.password_hash).toMatch(/^scrypt\$17\$8\$1\$/);
    expect(stored[0]?.password_hash).not.toContain('correct horse');
    const [logs] = await pool.query<(RowDataPacket & { event_type: string })[]>(
      'SELECT event_type FROM system_log WHERE user_id = ? ORDER BY log_id',
      [user.userId],
    );
    expect(logs.map((row) => row.event_type)).toContain('ACCOUNT_LOCKED');
  });
});

describe('learner models (IMP-015 transaction)', () => {
  let learnerId: string;
  beforeAll(async () => {
    const user = await new AccountService(new MySqlAccountStore(pool)).register({
      name: 'Model Learner',
      email: 'model@example.test',
      password: 'a long enough password',
    });
    learnerId = `u-${user.userId}`;
    await new MySqlLearnerStore(pool).openSession({
      lessonId: '00000000-0000-4000-8000-000000000001',
      learnerId,
      datasetId: 'test',
      scenarioId: 'test',
      locationName: 'Test place',
      routeId: 'route-test',
      startedAt: new Date().toISOString(),
    });
  });

  it('provisions all five rows once and survives a new store (restart)', async () => {
    const store = new MySqlLearnerStore(pool);
    const first = await store.chain(learnerId, CHAIN, configuration);
    const again = await new MySqlLearnerStore(pool).chain(learnerId, CHAIN, configuration);
    expect(again).toEqual(first);
    expect(Object.keys(first ?? {})).toEqual([...KNOWLEDGE_COMPONENT_IDS]);
    expect(first?.['KC-02'].scaffoldState).toBe('FADING');
  });

  it('records different eligible skies on concurrent starts and remembers the last on restart', async () => {
    const base = {
      learnerId,
      datasetId: 'practice-sky-test',
      locationName: 'Test site',
      scenarioId: 'night-a',
      routeId: 'route-a',
      startedAt: new Date().toISOString(),
    };
    const alternate = { scenarioId: 'night-b', routeId: 'route-b' };
    const start = (id: number) =>
      new MySqlLearnerStore(pool).openSession(
        {
          ...base,
          lessonId: `10000000-0000-4000-8000-00000000000${id}`,
        },
        alternate,
      );
    expect((await Promise.all([start(1), start(2)])).sort()).toEqual(['night-a', 'night-b']);
    expect(await start(3)).toBe('night-a');
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT scenario_id, route_id FROM assessment_session WHERE dataset_id = ? ORDER BY session_id',
      [base.datasetId],
    );
    expect(rows.map((r) => [r.scenario_id, r.route_id])).toEqual([
      ['night-a', 'route-a'],
      ['night-b', 'route-b'],
      ['night-a', 'route-a'],
    ]);
  });

  it('commits one attempt with the next state, and rejects a stale revision', async () => {
    const store = new MySqlLearnerStore(pool);
    const state = (await store.chain(learnerId, CHAIN, configuration)) as LearnerModelState;
    const kc = state['KC-02'];
    const next: LearnerModelState = {
      ...state,
      'KC-02': {
        ...kc,
        mastery: { ...kc.mastery, masteryProbability: 0.576, masteryRevision: 1 },
      },
    };
    const lesson = '00000000-0000-4000-8000-000000000001';
    expect(
      await store.commit(learnerId, CHAIN, 'KC-02', 0, next, {
        ...attemptOf(lesson, 0.2, 0.576),
        completedPhaseId: 'synthetic-phase-1',
      }),
    ).toBe('COMMITTED');
    expect(
      await store.commit(learnerId, CHAIN, 'KC-02', 0, next, {
        ...attemptOf(lesson, 0.2, 0.576),
        completedPhaseId: 'synthetic-phase-2',
      }),
    ).toBe('STALE_MASTERY_REVISION');
    expect(await new MySqlLearnerStore(pool).completedPhases(learnerId)).toEqual([
      'synthetic-phase-1',
    ]);
    const reloaded = await new MySqlLearnerStore(pool).chain(learnerId, CHAIN, configuration);
    expect(reloaded?.['KC-02'].mastery).toMatchObject({
      masteryProbability: 0.576,
      masteryRevision: 1,
    });
    expect(await store.attempts(learnerId)).toHaveLength(1);
    const user = await new MySqlAccountStore(pool).findByEmail('model@example.test');
    if (!user) throw Error('Missing learner');
    const report = new MySqlReportStore(pool);
    const legacy = { phaseId: 'prior-phase', routeIds: ['route-test'], scenarioIds: ['test'] };
    const progress = (phases: (typeof legacy)[]) =>
      report.progress(user, {
        configurationSha256: CHAIN,
        masteryThreshold: null,
        path: { datasetId: 'test', phases },
      });
    expect((await progress([legacy])).completedPhaseIds).not.toContain('prior-phase');
    await store.closeSession(lesson, new Date().toISOString());
    expect((await progress([legacy])).completedPhaseIds).not.toContain('prior-phase');
    const setEvidence = async (trace: object) => {
      await pool.query(
        'UPDATE assessment_attempt SET trace_json=? WHERE session_id=(SELECT session_id FROM assessment_session WHERE lesson_uuid=?)',
        [JSON.stringify(trace), lesson],
      );
      return progress([legacy]);
    };
    const evidence = attemptOf(lesson, 0.2, 0.576);
    const review = await setEvidence({ ...evidence, reviewInPhaseId: 'other' });
    expect(review.completedPhaseIds).not.toContain('prior-phase');
    expect(review.inProgressPhaseIds).toEqual([]);
    const partial = await setEvidence({ ...evidence, assessmentPhaseId: 'prior-phase' });
    expect(partial.inProgressPhaseIds).toEqual(['prior-phase']);
    expect(partial.completedPhaseIds).not.toContain('prior-phase');
    expect((await setEvidence(evidence)).completedPhaseIds).toContain('prior-phase');
    expect(
      (await progress([legacy, { ...legacy, phaseId: 'another' }])).completedPhaseIds,
    ).not.toContain('prior-phase');
  });

  it('reports a skill as mastered only after a stored first try without help (IMP-032)', async () => {
    const store = new MySqlLearnerStore(pool);
    const user = await new MySqlAccountStore(pool).findByEmail('model@example.test');
    if (!user) throw Error('Missing learner');
    const answer = async (revision: number, issued: 'FADING' | 'INDEPENDENT') => {
      const state = (await store.chain(learnerId, CHAIN, configuration)) as LearnerModelState;
      const kc = state['KC-05'];
      const next: LearnerModelState = {
        ...state,
        'KC-05': {
          mastery: { ...kc.mastery, masteryProbability: 0.97, masteryRevision: revision + 1 },
          scaffoldState: 'FADING',
          history: [
            ...kc.history,
            {
              purpose: 'LEARNING',
              scaffoldStateAtIssue: issued,
              attemptKind: 'FIRST_ATTEMPT',
              response: 'SCORED_CORRECT',
            },
          ],
        },
      };
      const lesson = '00000000-0000-4000-8000-000000000001';
      expect(
        await store.commit(learnerId, CHAIN, 'KC-05', revision, next, {
          ...attemptOf(lesson, 0.2, 0.97),
          knowledgeComponentId: 'KC-05',
        }),
      ).toBe('COMMITTED');
      const progress = await new MySqlReportStore(pool).progress(user, {
        configurationSha256: CHAIN,
        masteryThreshold: 0.85,
        masteryThresholdPolicy: configuration.masteryThreshold,
      });
      return progress.skills.find((skill) => skill.knowledgeComponentId === 'KC-05');
    };
    expect(await answer(0, 'FADING')).toMatchObject({
      meetsMasteryThreshold: true,
      mastered: false,
      nextWithoutHelp: true,
    });
    expect(await answer(1, 'INDEPENDENT')).toMatchObject({ mastered: true });
  });

  it('lets exactly one of two concurrent commits on the same revision win', async () => {
    const store = new MySqlLearnerStore(pool);
    const state = (await store.chain(learnerId, CHAIN, configuration)) as LearnerModelState;
    const kc = state['KC-03'];
    const next: LearnerModelState = {
      ...state,
      'KC-03': { ...kc, mastery: { ...kc.mastery, masteryProbability: 0.5, masteryRevision: 1 } },
    };
    const lesson = '00000000-0000-4000-8000-000000000001';
    const results = await Promise.all([
      store.commit(learnerId, CHAIN, 'KC-03', 0, next, attemptOf(lesson, 0.2, 0.5)),
      store.commit(learnerId, CHAIN, 'KC-03', 0, next, attemptOf(lesson, 0.2, 0.5)),
    ]);
    expect([...results].sort()).toEqual(['COMMITTED', 'STALE_MASTERY_REVISION']);
  });

  it('moves the skill an answer builds on in the same transaction, or neither (IMP-033)', async () => {
    const store = new MySqlLearnerStore(pool);
    const state = (await store.chain(learnerId, CHAIN, configuration)) as LearnerModelState;
    const move = (kc: 'KC-03' | 'KC-04', masteryProbability: number) => ({
      ...state[kc],
      mastery: {
        ...state[kc].mastery,
        masteryProbability,
        masteryRevision: state[kc].mastery.masteryRevision + 1,
      },
    });
    const next = { ...state, 'KC-03': move('KC-03', 0.11), 'KC-04': move('KC-04', 0.12) };
    const commit = (basisRevision: number) =>
      store.commit(learnerId, CHAIN, 'KC-04', state['KC-04'].mastery.masteryRevision, next, {
        ...attemptOf('00000000-0000-4000-8000-000000000001', 0.2, 0.12),
        knowledgeComponentId: 'KC-04',
        prerequisite: {
          knowledgeComponentId: 'KC-03',
          masteryBefore: 0.2,
          masteryAfter: 0.11,
          revisionBefore: basisRevision,
          revisionAfter: basisRevision + 1,
          masteredBefore: false,
          mastered: false,
          nextWithoutHelp: false,
        },
      });
    const revision = state['KC-03'].mastery.masteryRevision;
    const saved = async () => {
      const chain = await store.chain(learnerId, CHAIN, configuration);
      return [
        chain?.['KC-03'].mastery.masteryProbability,
        chain?.['KC-04'].mastery.masteryProbability,
      ];
    };
    const before = await saved();
    expect(await commit(revision + 5)).toBe('STALE_MASTERY_REVISION');
    expect(await saved()).toEqual(before);
    expect(await commit(revision)).toBe('COMMITTED');
    expect(await saved()).toEqual([0.11, 0.12]);
    expect((await store.attempts(learnerId)).at(-1)?.prerequisite?.masteryAfter).toBe(0.11);
  });
});

describe('HTTP: accounts, lessons, progress and analytics (UC-101, UC-103, UC-104, UC-105)', () => {
  const app = () =>
    createApp({
      accounts: {
        accountStore: new MySqlAccountStore(pool),
        learnerStore: new MySqlLearnerStore(pool),
        reports: new MySqlReportStore(pool),
      },
    });

  it('runs a signed-in learner through a lesson and shows it on the dashboard', async () => {
    const server = app();
    const agent = request.agent(server);
    const registered = await agent
      .post('/api/v2/auth/register')
      .send({ name: 'Dashboard Learner', email: 'dash@example.test', password: 'a good password' });
    expect(registered.status).toBe(201);
    expect(registered.headers['set-cookie']?.[0]).toMatch(
      /ufuq_session=.+HttpOnly; SameSite=Strict/,
    );
    const learnerId = registered.body.learnerId as string;
    expect((await agent.get('/api/v2/auth/me')).body.learnerId).toBe(learnerId);

    // Someone else cannot create or answer this learner's lessons.
    const stranger = await request(server).post('/api/v2/lessons').send({
      contractVersion: 'lesson.v2',
      datasetId: 'synthetic-technical',
      executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
      scenarioId: 'synthetic-scenario-a',
      learnerId,
      sessionPurpose: 'LEARNING',
    });
    expect(stranger.status).toBe(401);

    const lesson = await agent.post('/api/v2/lessons').send({
      contractVersion: 'lesson.v2',
      datasetId: 'synthetic-technical',
      executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
      scenarioId: 'synthetic-scenario-a',
      learnerId,
      sessionPurpose: 'LEARNING',
    });
    expect(lesson.status).toBe(201);
    const step = lesson.body.currentStep;
    const target = step.overlays.find((o: { kind: string }) => o.kind === 'PATTERN_OUTLINE')
      ?.memberHandles[0] as string;
    const targetEnu = lesson.body.stars.find((s: { handle: string }) => s.handle === target)
      .enu as number[];
    const path = `/api/v2/lessons/${lesson.body.lessonId}/steps/${step.stepId}/responses`;
    const answer = {
      contractVersion: 'lesson.v2',
      answer: {
        kind: 'SKY_POINT',
        azimuthRadians: Math.atan2(targetEnu[0] as number, targetEnu[1] as number),
        altitudeRadians: Math.asin(targetEnu[2] as number),
        fovRadians: Math.PI / 3,
      },
    };
    expect((await request(server).post(path).send(answer)).status).toBe(404);
    const answered = await agent.post(path).send(answer);
    expect(answered.status).toBe(200);
    expect(answered.body.result).toBe('CORRECT');

    const progress = await agent.get('/api/v2/progress');
    expect(progress.status).toBe(200);
    expect(progress.body.sessions[0]).toMatchObject({ attempts: 1, correct: 1 });
    expect(progress.body.attempts[0]).toMatchObject({
      knowledgeComponentId: 'KC-02',
      responseStatus: 'SCORED_CORRECT',
      hintsShown: true,
    });
    expect(progress.body.skills).toHaveLength(5);
    // The ring's "finished" and "mastered" come from the server's rows and threshold decision.
    expect(
      progress.body.skills.find(
        (skill: { knowledgeComponentId: string }) => skill.knowledgeComponentId === 'KC-02',
      ),
    ).toMatchObject({
      correct: 1,
      meetsMasteryThreshold: expect.any(Boolean),
      mastered: false,
    });

    expect((await agent.get('/api/v2/admin/analytics')).status).toBe(403);
    expect((await agent.post('/api/v2/phases/synthetic-phase-1/complete').send({})).status).toBe(
      400,
    );
    const done = await agent.post('/api/v2/phases/phase-1-turning-sky/complete').send({});
    expect(done.status).toBe(200);
    expect(done.body.completedPhaseIds).toEqual(['phase-1-turning-sky']);
    const afterOrientation = await agent.get('/api/v2/progress');
    expect(afterOrientation.status).toBe(200);
    expect(afterOrientation.body.completedPhaseIds).toEqual(['phase-1-turning-sky']);
    expect(afterOrientation.body.sessions[0]?.scenarioId).toBeDefined();
    expect(typeof afterOrientation.body.sessions[0]?.unaided).toBe('boolean');

    expect((await agent.post('/api/v2/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/v2/progress')).status).toBe(401);
  });

  it('resets only the signed-in learner’s own progress, and lets them start again', async () => {
    const server = app();
    const createFor = async (email: string) => {
      const agent = request.agent(server);
      const registered = await agent
        .post('/api/v2/auth/register')
        .send({ name: 'Reset Learner', email, password: 'a good password' });
      const learnerId = registered.body.learnerId as string;
      const start = () =>
        agent.post('/api/v2/lessons').send({
          contractVersion: 'lesson.v2',
          datasetId: 'synthetic-technical',
          executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
          scenarioId: 'synthetic-scenario-a',
          learnerId,
          sessionPurpose: 'LEARNING',
        });
      const lesson = await start();
      const step = lesson.body.currentStep;
      const answer = () =>
        agent.post(`/api/v2/lessons/${lesson.body.lessonId}/steps/${step.stepId}/responses`).send({
          contractVersion: 'lesson.v2',
          answer: {
            kind: 'SKY_POINT',
            azimuthRadians: 0,
            altitudeRadians: 1.5,
            fovRadians: Math.PI / 3,
          },
        });
      expect((await answer()).status).toBe(200);
      await agent.post('/api/v2/phases/phase-1-turning-sky/complete').send({});
      return { agent, answer, start };
    };
    const mine = await createFor('reset@example.test');
    const other = await createFor('keep@example.test');
    expect((await request(server).delete('/api/v2/progress')).status).toBe(401);
    expect((await mine.agent.delete('/api/v2/progress')).status).toBe(204);

    const progress = (await mine.agent.get('/api/v2/progress')).body;
    expect(progress.attempts).toEqual([]);
    expect(progress.sessions).toEqual([]);
    expect(progress.completedPhaseIds).toEqual([]);
    expect(progress.skills.every((skill: { attempts: number }) => skill.attempts === 0)).toBe(true);
    // The account stays signed in, its old lesson is gone and a new one starts from the beginning.
    expect((await mine.agent.get('/api/v2/auth/me')).status).toBe(200);
    expect((await mine.answer()).status).toBe(404);
    expect((await mine.start()).status).toBe(201);

    const kept = (await other.agent.get('/api/v2/progress')).body;
    expect(kept.attempts).toHaveLength(1);
    expect(kept.completedPhaseIds).toEqual(['phase-1-turning-sky']);
  });

  it('shows administrators read-only aggregate analytics', async () => {
    await new AccountService(new MySqlAccountStore(pool)).register(
      { name: 'Admin', email: 'admin@example.test', password: 'an admin password' },
      'ADMIN',
    );
    const agent = request.agent(app());
    expect(
      (
        await agent
          .post('/api/v2/auth/login')
          .send({ email: 'admin@example.test', password: 'an admin password' })
      ).status,
    ).toBe(200);
    const analytics = await agent.get('/api/v2/admin/analytics');
    expect(analytics.status).toBe(200);
    expect(analytics.body.totals.learners).toBeGreaterThanOrEqual(3);
    expect(analytics.body.totals.administrators).toBe(1);
    expect(analytics.body.totals.attempts).toBeGreaterThanOrEqual(2);
    expect(analytics.body.skills).toHaveLength(5);
    expect(analytics.body.skills[0].learnersMastered).toEqual(expect.any(Number));
    // Accounts: blocking is stored, ends the session and is listed (IMP-033).
    const learner = request.agent(app());
    const learnerLogin = await learner
      .post('/api/v2/auth/login')
      .send({ email: 'keep@example.test', password: 'a good password' });
    const id = learnerLogin.body.learnerId.slice(2);
    const blocked = await agent.post(`/api/v2/admin/accounts/${id}`).send({ action: 'BLOCK' });
    expect(blocked.status).toBe(200);
    expect(
      blocked.body.accounts.find((a: { email: string }) => a.email === 'keep@example.test'),
    ).toMatchObject({ status: 'BLOCKED', lastSignIn: expect.any(String) });
    expect((await learner.get('/api/v2/auth/me')).status).toBe(401);
    expect((await agent.get('/api/v2/progress')).status).toBe(403);
    expect(analytics.body.recentLogs.map((l: { eventType: string }) => l.eventType)).toContain(
      'ACCESS_DENIED',
    );
  });
});

describe('demo accounts (owner request: simple admin and learner logins)', () => {
  it('lets the seeded administrators and learners sign in with the demo password', async () => {
    const service = new AccountService(new MySqlAccountStore(pool));
    for (const account of DEMO_ACCOUNTS)
      await service.register(
        { name: account.name, email: account.email, password: DEMO_PASSWORD },
        account.role,
      );
    const app = createApp({
      accounts: {
        accountStore: new MySqlAccountStore(pool),
        learnerStore: new MySqlLearnerStore(pool),
        reports: new MySqlReportStore(pool),
      },
    });
    for (const account of DEMO_ACCOUNTS) {
      const agent = request.agent(app);
      const login = await agent
        .post('/api/v2/auth/login')
        .send({ email: account.email, password: DEMO_PASSWORD });
      expect(login.status).toBe(200);
      expect(login.body.role).toBe(account.role);
      expect((await agent.get('/api/v2/admin/analytics')).status).toBe(
        account.role === 'ADMIN' ? 200 : 403,
      );
    }
    // Registering the same address again is refused; the demo password is too short to register with.
    expect(
      (
        await request(app)
          .post('/api/v2/auth/register')
          .send({ name: 'x', email: 'new@ufuq.test', password: DEMO_PASSWORD })
      ).status,
    ).toBe(400);
  });
});
