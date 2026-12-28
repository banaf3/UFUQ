/**
 * Which earlier skill comes back as one quick review question (IMP-035). Pure: the choice is
 * made from the path's own data and the learner's record, never from a named figure.
 */
import type { LessonContentPayload } from '@ufuq/catalogue-schema';
import {
  isSkillMastered,
  type KnowledgeComponentId,
  type LearnerModelState,
  type MasteryThresholdPolicy,
  supportToIssue,
} from '@ufuq/tutoring-core';

import type { StoredAttempt } from '../learners/learner-store.js';

export interface ReviewTopic {
  readonly skillId: KnowledgeComponentId;
  /** The earlier phase that teaches the skill: its nights show the figure well. */
  readonly phaseId: string;
  readonly routeId: string;
  readonly stepId: string;
}

/**
 * The figures taught before a phase that has no find-the-figure question of its own. Skills a
 * phase asks for, or builds on, are practised there anyway and need no extra question.
 */
export function reviewTopics(content: LessonContentPayload, phaseId: string): ReviewTopic[] {
  const path = [...content.learningPath].sort((a, b) => a.order - b.order);
  const index = path.findIndex((phase) => phase.phaseId === phaseId);
  const firstFigure = (ids: readonly string[]) =>
    content.routes
      .filter((route) => ids.includes(route.stableId))
      .flatMap((route) =>
        route.steps
          .filter((step) => step.taskKind === 'IDENTIFY_PATTERN_MEMBER')
          .map((step) => ({ route, step })),
      );
  const phase = path[index];
  if (!phase || phase.ringSkillIds.length === 0 || firstFigure(phase.routeIds).length > 0)
    return [];
  const topics = new Map<KnowledgeComponentId, ReviewTopic>();
  for (const earlier of path.slice(0, index))
    for (const { route, step } of firstFigure(earlier.routeIds)) {
      const skillId = step.knowledgeComponentId;
      if (skillId !== null && !topics.has(skillId))
        topics.set(skillId, {
          skillId,
          phaseId: earlier.phaseId,
          routeId: route.stableId,
          stepId: step.stepId,
        });
    }
  return [...topics.values()];
}

/** Skills in the order they were last asked, the longest ago (or never) first. */
export function longestAgoFirst<T>(
  items: readonly T[],
  skillOf: (item: T) => KnowledgeComponentId | null,
  attempts: readonly Pick<StoredAttempt, 'knowledgeComponentId'>[],
): T[] {
  const last = (item: T) =>
    attempts.map((a) => a.knowledgeComponentId).lastIndexOf(skillOf(item) as KnowledgeComponentId);
  return [...items].sort((a, b) => last(a) - last(b));
}

/**
 * The review to ask now, or null. A skill never tried is not reviewed: it was not learnt yet.
 * A skill whose next question still needs help comes first, then one not mastered, then a
 * mastered one, each the longest ago first. A mastered skill is only checked, so a phase asks
 * for that once and not in every round.
 */
export function chooseReview(
  topics: readonly ReviewTopic[],
  phaseId: string,
  chain: LearnerModelState,
  threshold: MasteryThresholdPolicy | null,
  attempts: readonly Pick<StoredAttempt, 'knowledgeComponentId' | 'reviewInPhaseId'>[],
): ReviewTopic | null {
  const checked = attempts.some((attempt) => attempt.reviewInPhaseId === phaseId);
  const need = ({ skillId }: ReviewTopic) => {
    const state = chain[skillId];
    if (isSkillMastered(state.mastery.masteryProbability, state.history, threshold)) return 2;
    return supportToIssue(state, threshold) === 'INDEPENDENT' ? 1 : 0;
  };
  const due = topics.filter(
    (topic) => chain[topic.skillId].history.length > 0 && !(checked && need(topic) === 2),
  );
  return (
    longestAgoFirst(due, (topic) => topic.skillId, attempts).sort((a, b) => need(a) - need(b))[0] ??
    null
  );
}
