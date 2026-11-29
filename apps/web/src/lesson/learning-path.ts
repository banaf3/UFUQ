/**
 * Learning-path navigation (docs/LEARNING_PATH.md): which phase follows the current one and
 * which night a phase's worked example uses. Pure. The phase list shows no scores; mastery
 * stays on the server, where it sets the support of the next assessment.
 */
import type { LearningPhaseV2 } from '@ufuq/contracts';

/**
 * The phase after the current one in path order; the first phase when nothing is current;
 * null after the last phase.
 */
export function nextPhase(
  phases: readonly LearningPhaseV2[],
  currentPhaseId: string | null,
): LearningPhaseV2 | null {
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  if (currentPhaseId === null) return ordered[0] ?? null;
  const index = ordered.findIndex((phase) => phase.phaseId === currentPhaseId);
  return index < 0 ? (ordered[0] ?? null) : (ordered[index + 1] ?? null);
}

/** Choose a worked example. Assessment selection belongs to the server. */
export function scenarioForPractice(phase: LearningPhaseV2): string | null {
  return phase.scenarioIds[Math.floor(Math.random() * phase.scenarioIds.length)] ?? null;
}
