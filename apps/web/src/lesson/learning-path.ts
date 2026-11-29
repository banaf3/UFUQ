/**
 * Learning-path progress (docs/LEARNING_PATH.md): how full each phase's ring is, which phase
 * comes next, and which scenario a phase is practised in next. Pure; the mastery values are
 * the server's BKT estimates, never computed here.
 */
import type { LearningPhaseV2 } from '@ufuq/contracts';

export interface SkillMastery {
  readonly knowledgeComponentId: string;
  readonly masteryProbability: number | null;
}

export interface PhaseProgress {
  readonly phase: LearningPhaseV2;
  /** The lowest mastery among the ring's skills (0 when a skill has no estimate yet). */
  readonly mastery: number;
  /** How full the ring is: mastery over the threshold, at most 1. */
  readonly fill: number;
  readonly complete: boolean;
  /** True when no ring skill has been practised yet. */
  readonly untouched: boolean;
}

/** The report's mastery threshold, used when the configuration gives none. */
export const DEFAULT_THRESHOLD = 0.85;

export function phaseProgress(
  phases: readonly LearningPhaseV2[],
  skills: readonly SkillMastery[],
  threshold: number | null,
): PhaseProgress[] {
  const limit = threshold ?? DEFAULT_THRESHOLD;
  const byId = new Map(skills.map((s) => [s.knowledgeComponentId, s.masteryProbability]));
  return [...phases]
    .sort((a, b) => a.order - b.order)
    .map((phase) => {
      const values = phase.ringSkillIds.map((id) => byId.get(id) ?? null);
      const mastery = Math.min(...values.map((v) => v ?? 0));
      return {
        phase,
        mastery,
        fill: Math.max(0, Math.min(1, mastery / limit)),
        complete: values.every((v) => v !== null && v >= limit),
        untouched: values.every((v) => v === null),
      };
    });
}

/** The first phase not yet complete (the recommended one), or null when all are. */
export function nextPhaseId(progress: readonly PhaseProgress[]): string | null {
  return progress.find((p) => !p.complete)?.phase.phaseId ?? null;
}

/** The scenario for a phase's next practice: its scenarios in turn. */
export function scenarioForPractice(phase: LearningPhaseV2, practised: number): string | null {
  const count = phase.scenarioIds.length;
  if (count === 0) return null;
  return phase.scenarioIds[((practised % count) + count) % count] ?? null;
}

/** The SVG stroke-dash values for a ring of radius r filled to a fraction. */
export function ringDash(radius: number, fill: number): { dashArray: string; dashOffset: number } {
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, fill));
  return {
    dashArray: circumference.toFixed(3),
    dashOffset: Number((circumference * (1 - clamped)).toFixed(3)),
  };
}
