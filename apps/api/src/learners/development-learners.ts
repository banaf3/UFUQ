/**
 * IMP-016 development fixture identity: an in-memory learner register for local technical
 * work and tests. It is composed only when the server is started with the explicit opt-in
 * (or as the store of a test) and holds no personal data. Each learner keeps one
 * learner-model chain per learning-configuration payload hash, so a new configuration
 * version starts a new chain instead of silently continuing an old one (BKT-002).
 */
import { randomBytes } from 'node:crypto';

import {
  type KnowledgeComponentId,
  type LearnerModelState,
  type LearningConfigurationPayload,
  provisionLearnerModel,
} from '@ufuq/tutoring-core';

import type {
  CommitResult,
  LearnerStore,
  StoredAttempt,
  StoredLessonSession,
} from './learner-store.js';

export type { StoredAttempt } from './learner-store.js';

interface DevelopmentLearner {
  readonly learnerId: string;
  readonly chains: Map<string, LearnerModelState>;
  readonly attempts: StoredAttempt[];
  readonly lastScenarioByDataset: Map<string, string>;
  readonly completedPhases: Set<string>;
}

export class DevelopmentLearnerRegistry implements LearnerStore {
  readonly kind = 'IN_MEMORY' as const;
  private readonly learners = new Map<string, DevelopmentLearner>();
  private readonly sessions = new Map<string, StoredLessonSession & { endedAt: string | null }>();

  constructor(private readonly maximumLearners = 200) {}

  create(learnerId?: string): { readonly learnerId: string } {
    if (this.learners.size >= this.maximumLearners) {
      const oldest = this.learners.keys().next().value;
      if (oldest !== undefined) this.learners.delete(oldest);
    }
    let id = learnerId;
    if (id === undefined) {
      do id = `dev-learner-${randomBytes(8).toString('hex')}`;
      while (this.learners.has(id));
    }
    const learner: DevelopmentLearner = {
      learnerId: id,
      chains: new Map(),
      attempts: [],
      lastScenarioByDataset: new Map(),
      completedPhases: new Set(),
    };
    this.learners.set(id, learner);
    return learner;
  }

  learnerExists(learnerId: string): Promise<boolean> {
    return Promise.resolve(this.learners.has(learnerId));
  }

  chain(
    learnerId: string,
    chainKey: string,
    configuration: LearningConfigurationPayload,
  ): Promise<LearnerModelState | null> {
    const learner = this.learners.get(learnerId);
    if (!learner) return Promise.resolve(null);
    const existing = learner.chains.get(chainKey);
    if (existing) return Promise.resolve(existing);
    const provisioned = provisionLearnerModel(configuration);
    if (provisioned !== null) learner.chains.set(chainKey, provisioned);
    return Promise.resolve(provisioned);
  }

  /** Stores the next model state and its attempt record together (one synchronous step). */
  commit(
    learnerId: string,
    chainKey: string,
    knowledgeComponentId: KnowledgeComponentId,
    expectedRevision: number,
    nextState: LearnerModelState,
    attempt: StoredAttempt,
  ): Promise<CommitResult> {
    const learner = this.learners.get(learnerId);
    const current = learner?.chains.get(chainKey);
    if (!learner || !current) return Promise.resolve('STALE_MASTERY_REVISION');
    if (current[knowledgeComponentId].mastery.masteryRevision !== expectedRevision)
      return Promise.resolve('STALE_MASTERY_REVISION');
    const basis = attempt.prerequisite;
    if (
      basis &&
      current[basis.knowledgeComponentId].mastery.masteryRevision !== basis.revisionBefore
    )
      return Promise.resolve('STALE_MASTERY_REVISION');
    learner.chains.set(chainKey, nextState);
    learner.attempts.push(attempt);
    if (attempt.completedPhaseId) learner.completedPhases.add(attempt.completedPhaseId);
    return Promise.resolve('COMMITTED');
  }

  attempts(learnerId: string): Promise<readonly StoredAttempt[]> {
    return Promise.resolve(this.learners.get(learnerId)?.attempts ?? []);
  }

  openSession(
    session: StoredLessonSession,
    alternative?: Pick<StoredLessonSession, 'scenarioId' | 'routeId'>,
  ): Promise<string> {
    const learner = this.learners.get(session.learnerId);
    if (!learner) throw new Error('Unknown development learner.');
    const last = learner.lastScenarioByDataset.get(session.datasetId);
    const selected = alternative && last === session.scenarioId ? alternative : session;
    this.sessions.set(session.lessonId, { ...session, ...selected, endedAt: null });
    learner.lastScenarioByDataset.set(session.datasetId, selected.scenarioId);
    return Promise.resolve(selected.scenarioId);
  }

  closeSession(lessonId: string, endedAt: string): Promise<void> {
    const session = this.sessions.get(lessonId);
    if (session) session.endedAt = endedAt;
    return Promise.resolve();
  }

  completePhase(learnerId: string, phaseId: string): Promise<void> {
    this.learners.get(learnerId)?.completedPhases.add(phaseId);
    return Promise.resolve();
  }

  completedPhases(learnerId: string): Promise<readonly string[]> {
    return Promise.resolve([...(this.learners.get(learnerId)?.completedPhases ?? [])]);
  }

  reset(learnerId: string): Promise<void> {
    const learner = this.learners.get(learnerId);
    if (learner) {
      learner.chains.clear();
      learner.attempts.length = 0;
      learner.lastScenarioByDataset.clear();
      learner.completedPhases.clear();
      for (const [lessonId, session] of this.sessions)
        if (session.learnerId === learnerId) this.sessions.delete(lessonId);
    }
    return Promise.resolve();
  }
}
