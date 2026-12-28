/**
 * Learner persistence port (IMP-015). The lesson service keeps lesson presentation state in
 * memory, but every learner-model state and attempt goes through this port, so a learner's
 * mastery per knowledge component survives restarts when the MySQL adapter is composed.
 *
 * One accepted attempt and the next learner-model state are committed together, guarded by
 * the knowledge component's mastery revision: a stale revision commits nothing.
 */
import type { TutoringTraceV2 } from '@ufuq/contracts';
import type {
  KnowledgeComponentId,
  LearnerModelState,
  LearningConfigurationPayload,
  ScaffoldState,
} from '@ufuq/tutoring-core';

export interface StoredAttempt extends TutoringTraceV2 {
  readonly assessmentPhaseId?: string;
  /** Present only on the server-accepted final step of an explicit phase. */
  readonly completedPhaseId?: string;
  /** Present on answers to a quick review: the phase that asked for it (IMP-035). */
  readonly reviewInPhaseId?: string;
  readonly lessonId: string;
  readonly stepId: string;
  readonly datasetId: string;
  readonly cueSnapshotId: string;
  readonly issuedCueIds: readonly string[];
  /** Untrusted client diagnostics, stored apart from the evidence classification. */
  readonly clientTelemetry: { readonly renderedCueIds: readonly string[] } | null;
  /** The learner's answer as recorded (a star handle set or an azimuth), never a catalogue id. */
  readonly userAnswer: string;
  /** Seconds from the step being issued to the answer. */
  readonly timeTakenSeconds: number;
  /** Whether any visual support was shown (report Table 3-11, HINTSSHOWN). */
  readonly hintsShown: boolean;
  /** The support the question was issued with (it can be less than the policy's state). */
  readonly issuedSupport?: ScaffoldState | null;
  /** Route helper family and descriptive sky-tilt bucket (for single-skill BKT analysis). */
  readonly helperRouteId?: string;
  readonly skyBucket?: string | null;
  readonly attemptedAt: string;
}

/** An assessment session row (report Table 3-10). */
export interface StoredLessonSession {
  readonly lessonId: string;
  readonly learnerId: string;
  readonly datasetId: string;
  readonly scenarioId: string;
  readonly locationName: string;
  readonly routeId: string;
  readonly startedAt: string;
}

export type CommitResult = 'COMMITTED' | 'STALE_MASTERY_REVISION';

export interface LearnerStore {
  readonly kind: 'IN_MEMORY' | 'MYSQL';
  /** True when the learner exists and may hold a learner model. */
  learnerExists(learnerId: string): Promise<boolean>;
  /**
   * The learner's model chain for one configuration payload hash; all five KC rows are
   * provisioned together on first use. Null when the configuration has no parameter set.
   */
  chain(
    learnerId: string,
    chainKey: string,
    configuration: LearningConfigurationPayload,
  ): Promise<LearnerModelState | null>;
  /** Stores the attempt and the next state of one KC atomically, or nothing if stale. */
  commit(
    learnerId: string,
    chainKey: string,
    knowledgeComponentId: KnowledgeComponentId,
    expectedRevision: number,
    nextState: LearnerModelState,
    attempt: StoredAttempt,
  ): Promise<CommitResult>;
  attempts(learnerId: string): Promise<readonly StoredAttempt[]>;
  /** Atomically use the alternative if the preferred sky was issued last for this learner/dataset. */
  openSession(
    session: StoredLessonSession,
    alternative?: Pick<StoredLessonSession, 'scenarioId' | 'routeId'>,
  ): Promise<string>;
  closeSession(lessonId: string, endedAt: string): Promise<void>;
  /** Records completion of a completion-only orientation phase (idempotent). */
  completePhase?(learnerId: string, phaseId: string, completedAt: string): Promise<void>;
  completedPhases?(learnerId: string): Promise<readonly string[]>;
  /** Deletes all of one learner's progress together: models, sessions, attempts and phases. */
  reset(learnerId: string): Promise<void>;
}
