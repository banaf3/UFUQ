import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { LessonContentPayload } from '@ufuq/catalogue-schema';
import type { LessonSessionV2, StepFeedbackV2 } from '@ufuq/contracts';
import type { LearnerModelState, MasteryThresholdPolicy } from '@ufuq/tutoring-core';

import { createApp, defaultDataDirectory } from '../app.js';
import { chooseReview, longestAgoFirst, reviewTopics } from './quick-review.js';

const file = join(defaultDataDirectory(), 'lesson-content-v1.json');
const available = existsSync(file);
const content = available
  ? (JSON.parse(readFileSync(file, 'utf8')) as { payload: LessonContentPayload }).payload
  : null;
const NORTH = 'phase-4-true-north';
const DEG = Math.PI / 180;

describe.skipIf(!content)('quick review (IMP-035)', () => {
  const topics = (phaseId: string) =>
    reviewTopics(content as LessonContentPayload, phaseId).map((t) => t.skillId);

  it('is offered only where no question asks for a figure', () => {
    expect(content?.learningPath.map((p) => topics(p.phaseId))).toEqual([
      [],
      [],
      [],
      ['KC-01', 'KC-02'],
      ['KC-01', 'KC-02'],
      [],
    ]);
  });

  const policy = {
    kind: 'NUMERIC',
    thresholdProbability: 0.85,
  } as unknown as MasteryThresholdPolicy;
  const never = { mastery: { masteryProbability: 0.2 }, scaffoldState: 'FADING', history: [] };
  const tried = (masteryProbability: number, response: string) => ({
    mastery: { masteryProbability },
    scaffoldState: 'FADING',
    history: [
      {
        purpose: 'LEARNING',
        attemptKind: 'FIRST_ATTEMPT',
        scaffoldStateAtIssue: masteryProbability > 0.85 ? 'INDEPENDENT' : 'FADING',
        response,
      },
    ],
  });
  const chain = (one: object, two: object) =>
    ({ 'KC-01': one, 'KC-02': two }) as unknown as LearnerModelState;
  const asked = (...ids: string[]) => ids.map((id) => ({ knowledgeComponentId: id as 'KC-01' }));
  const choose = (state: LearnerModelState, attempts: Parameters<typeof chooseReview>[4]) =>
    chooseReview(
      reviewTopics(content as LessonContentPayload, NORTH),
      NORTH,
      state,
      policy,
      attempts,
    )?.skillId ?? null;
  const right = tried(0.57, 'SCORED_CORRECT');
  const missed = tried(0.4, 'SCORED_INCORRECT');

  it('never reviews a skill that was not tried', () => {
    expect(choose(chain(never, never), [])).toBeNull();
    expect(choose(chain(never, right), asked('KC-02'))).toBe('KC-02');
  });

  it('puts the skill that still needs help first, then the one asked longest ago', () => {
    expect(choose(chain(right, missed), asked('KC-01', 'KC-02'))).toBe('KC-02');
    expect(choose(chain(right, right), asked('KC-01', 'KC-02'))).toBe('KC-01');
    expect(choose(chain(right, right), asked('KC-02', 'KC-01'))).toBe('KC-02');
    expect(longestAgoFirst(['KC-01', 'KC-02'] as const, (id) => id, asked('KC-01'))[0]).toBe(
      'KC-02',
    );
  });

  // Walks the real path as a learner does, on random nights over Pekan.
  const walk = async (missAt: string | null) => {
    const app = createApp({ enableReviewPreview: true, enableDevelopmentIdentity: true });
    const learnerId = (await request(app).post('/api/v2/development-learners').send({})).body
      .learnerId as string;
    const base = { contractVersion: 'lesson.v2', datasetId: 'profile-v1-umpsa-pekan' };
    const scope = { executionScope: 'REVIEW_PREVIEW' };
    const log: string[] = [];
    const answer = (lesson: LessonSessionV2, skill: string) => {
      if (skill === 'KC-04') return { kind: 'DIRECTION', azimuthRadians: 0 };
      if (skill === 'KC-05') return { kind: 'DIRECTION', azimuthRadians: 292 * DEG };
      const stars = lesson.stars.filter((s) => s.visualMagnitude !== null);
      const jady = stars.find(
        (s) => Math.abs((s.visualMagnitude as number) - 1.97) < 0.06 && (s.enu[1] as number) > 0.99,
      ) as (typeof stars)[number];
      const fromJady = (s: (typeof stars)[number]) =>
        Math.acos(s.enu.reduce((t, x, k) => t + x * (jady.enu[k] as number), 0)) / DEG;
      // One bright member of each figure, by its brightness and distance from al-Jady.
      const near = (magnitude: number, distance: number) =>
        stars.find(
          (s) =>
            Math.abs((s.visualMagnitude as number) - magnitude) < 0.06 &&
            Math.abs(fromJady(s) - distance) < 1.2,
        ) as (typeof stars)[number];
      const { enu } =
        skill === 'KC-03' ? jady : skill === 'KC-01' ? near(1.76, 34.3) : near(2.15, 28.7);
      return {
        kind: 'SKY_POINT',
        azimuthRadians:
          (Math.atan2(enu[0] as number, enu[1] as number) + 2 * Math.PI) % (2 * Math.PI),
        altitudeRadians: Math.asin(enu[2] as number),
        fovRadians: 0.5,
      };
    };
    const play = async (lesson: LessonSessionV2, label: string) => {
      let step = lesson.currentStep;
      while (step) {
        const skill = step.knowledgeComponentId as string;
        const send = async (given: object) =>
          (
            await request(app)
              .post(`/api/v2/lessons/${lesson.lessonId}/steps/${step?.stepId}/responses`)
              .send({ contractVersion: 'lesson.v2', answer: given })
          ).body as StepFeedbackV2;
        const help = step.support.cueIds.length > 0 ? 'help' : 'alone';
        const miss = missAt === `${label} ${skill}`;
        if (miss)
          await send({ kind: 'SKY_POINT', azimuthRadians: 3, altitudeRadians: 1, fovRadians: 0.5 });
        const result = await send(answer(lesson, skill));
        expect(result.result, `${label} ${skill}`).toBe('CORRECT');
        log.push(
          `${label} ${skill} ${help}${miss ? ' missed' : ''}${result.trace?.mastered ? ' mastered' : ''}`,
        );
        step = result.nextStep;
      }
    };
    const round = async (phase: number) => {
      const phaseId = content?.learningPath[phase - 1]?.phaseId as string;
      const night = await request(app)
        .post('/api/v2/nights')
        .send({ ...base, ...scope, placeId: 'pekan', when: 'RANDOM', phaseId });
      expect(night.status).toBe(201);
      const lesson = (
        await request(app)
          .post('/api/v2/lessons')
          .send({
            ...base,
            ...scope,
            scenarioId: night.body.scenarioId,
            varyScenario: true,
            learnerId,
            sessionPurpose: 'LEARNING',
            phaseId,
          })
      ).body as LessonSessionV2;
      if (lesson.review) {
        // Its own night, one question, and the phase is not finished by it.
        expect(lesson.review.scenario.scenarioId).not.toBe(lesson.scenario.scenarioId);
        expect(lesson.review.currentStep?.stepCount).toBe(1);
        await play(lesson.review, `${phase} review`);
      }
      await play(lesson, `${phase}`);
    };
    return { round, log };
  };

  it('asks each figure again without help, once, on the way through the path', async () => {
    const { round, log } = await walk(null);
    for (const phase of [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]) await round(phase);
    expect(log).toMatchInlineSnapshot(`
      [
        "2 KC-01 help",
        "2 KC-03 help",
        "2 KC-01 alone mastered",
        "2 KC-03 alone mastered",
        "3 KC-02 help",
        "3 KC-03 alone mastered",
        "3 KC-02 alone mastered",
        "3 KC-03 alone mastered",
        "4 review KC-01 alone mastered",
        "4 KC-04 help",
        "4 KC-04 alone mastered",
        "5 review KC-02 alone mastered",
        "5 KC-04 alone mastered",
        "5 KC-05 help",
        "5 KC-04 alone mastered",
        "5 KC-05 alone mastered",
        "6 KC-01 alone mastered",
        "6 KC-03 alone mastered",
        "6 KC-04 alone mastered",
        "6 KC-05 alone mastered",
        "6 KC-02 alone mastered",
        "6 KC-03 alone mastered",
        "6 KC-04 alone mastered",
        "6 KC-05 alone mastered",
      ]
    `);
  }, 60_000);

  it('brings help back for a missed review only, and leaves the phase itself alone', async () => {
    const { round, log } = await walk('4 review KC-01');
    for (const phase of [2, 3, 4, 4]) await round(phase);
    expect(log).toMatchInlineSnapshot(`
      [
        "2 KC-01 help",
        "2 KC-03 help",
        "3 KC-02 help",
        "3 KC-03 alone mastered",
        "4 review KC-01 alone missed",
        "4 KC-04 help",
        "4 review KC-01 help missed",
        "4 KC-04 alone mastered",
      ]
    `);
  }, 60_000);
});
