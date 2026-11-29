/**
 * Learning-path progress (docs/LEARNING_PATH.md): separates orientation completion, BKT
 * skill mastery, descriptive sky-position coverage, and unaided capstone passes per helper
 * family. Pure; mastery probabilities and session records come from the server.
 */
import type { LearningPhaseV2, ProgressV1 } from '@ufuq/contracts';

export interface SkillMastery {
  readonly knowledgeComponentId: string;
  readonly masteryProbability: number | null;
}

export interface LearningPathHistory {
  readonly completedPhaseIds?: readonly string[];
  readonly sessions?: ProgressV1['sessions'];
}

export interface PhaseProgress {
  readonly phase: LearningPhaseV2;
  /** The lowest mastery among the ring's skills (0 when none yet; 1 for completed orientation). */
  readonly mastery: number;
  /** How full the ring is, in [0, 1]. */
  readonly fill: number;
  readonly complete: boolean;
  /** True when the phase has not been practised or completed yet. */
  readonly untouched: boolean;
  /** Distinct curated skies practised for this phase (descriptive only; not a BKT skill). */
  readonly practisedSkies: number;
  readonly totalSkies: number;
  /** For CAPSTONE phases: how many helper families have an unaided pass vs required. */
  readonly capstonePassed: number;
  readonly capstoneRequired: number;
  /** Human-readable secondary status for the sidebar. */
  readonly statusNote: string | null;
}

/** The report's mastery threshold, used when the configuration gives none. */
export const DEFAULT_THRESHOLD = 0.85;

export function phaseProgress(
  phases: readonly LearningPhaseV2[],
  skills: readonly SkillMastery[],
  threshold: number | null,
  history?: LearningPathHistory,
): PhaseProgress[] {
  const limit = threshold ?? DEFAULT_THRESHOLD;
  const byId = new Map(skills.map((s) => [s.knowledgeComponentId, s.masteryProbability]));
  const completedPhases = new Set(history?.completedPhaseIds ?? []);
  const sessions = history?.sessions ?? [];

  return [...phases]
    .sort((a, b) => a.order - b.order)
    .map((phase) => {
      const scenarioSet = new Set(phase.scenarioIds);
      const practised = new Set(
        sessions
          .map((s) => s.scenarioId)
          .filter((id): id is string => id !== undefined && scenarioSet.has(id)),
      );
      const practisedSkies = practised.size;
      const totalSkies = phase.scenarioIds.length;
      const isOrientation = phase.phaseKind === 'ORIENTATION' || phase.ringSkillIds.length === 0;

      if (isOrientation) {
        const complete = completedPhases.has(phase.phaseId);
        return {
          phase,
          mastery: complete ? 1 : 0,
          fill: complete ? 1 : 0,
          complete,
          untouched: !complete,
          practisedSkies,
          totalSkies,
          capstonePassed: 0,
          capstoneRequired: 0,
          statusNote: complete ? 'Orientation complete' : 'Unscored orientation',
        };
      }

      const values = phase.ringSkillIds.map((id) => byId.get(id) ?? null);
      const mastery = Math.min(...values.map((v) => v ?? 0));
      const skillsMastered = values.every((v) => v !== null && v >= limit);
      const baseFill = Math.max(0, Math.min(1, mastery / limit));

      if (phase.phaseKind === 'CAPSTONE') {
        const capstoneRequired = phase.capstoneTargetCount ?? 2;
        const unaidedRoutes = new Set(
          sessions.filter((s) => s.unaided === true && s.attempts >= 4).map((s) => s.routeId),
        );
        const capstonePassed = Math.min(capstoneRequired, unaidedRoutes.size);
        const capstonesDone = capstoneRequired === 0 || capstonePassed >= capstoneRequired;
        const complete = skillsMastered && capstonesDone;
        // Never fill the capstone ring to 100% until unaided capstone transfer is earned.
        const fill = complete
          ? 1
          : capstoneRequired > 0
            ? Math.min(0.9, baseFill * 0.5 + (capstonePassed / capstoneRequired) * 0.5)
            : Math.min(0.9, baseFill);
        const statusNote = complete
          ? `Unaided capstone passed (${capstonePassed}/${capstoneRequired})`
          : skillsMastered
            ? `Skills ready · ${capstonePassed}/${capstoneRequired} unaided capstones`
            : capstonePassed > 0
              ? `${capstonePassed}/${capstoneRequired} unaided capstones`
              : null;
        return {
          phase,
          mastery,
          fill,
          complete,
          untouched: values.every((v) => v === null) && capstonePassed === 0,
          practisedSkies,
          totalSkies,
          capstonePassed,
          capstoneRequired,
          statusNote,
        };
      }

      const statusNote =
        practisedSkies > 0 ? `Practised in ${practisedSkies} of ${totalSkies} skies` : null;
      return {
        phase,
        mastery,
        fill: baseFill,
        complete: skillsMastered,
        untouched: values.every((v) => v === null),
        practisedSkies,
        totalSkies,
        capstonePassed: 0,
        capstoneRequired: 0,
        statusNote,
      };
    });
}

/** The first phase not yet complete (the recommended one), or null when all are. */
export function nextPhaseId(progress: readonly PhaseProgress[]): string | null {
  return progress.find((p) => !p.complete)?.phase.phaseId ?? null;
}

/** Choose a worked example. Assessment selection belongs to the server. */
export function scenarioForPractice(phase: LearningPhaseV2): string | null {
  return phase.scenarioIds[Math.floor(Math.random() * phase.scenarioIds.length)] ?? null;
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
