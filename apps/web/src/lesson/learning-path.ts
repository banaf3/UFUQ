/**
 * Learning-path navigation and phase rings (docs/LEARNING_PATH.md). Pure. Each phase ring
 * has one segment per skill the phase assesses: not yet, finished (answered correctly in an
 * assessment) or mastered (the server's BKT threshold decision). It shows no percentages;
 * mastery itself stays on the server, where it also sets the support of the next assessment.
 */
import type { LearningPhaseV2, SkillProgressV1, TutoringTraceV2 } from '@ufuq/contracts';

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

/** Follow the sequence first. After the first pass, revisit skills below mastery. */
export function suggestedPhase(
  phases: readonly LearningPhaseV2[],
  records: SkillRecords,
  completed: ReadonlySet<string>,
) {
  const ordered = [...phases].filter((p) => p.scenarioIds.length).sort((a, b) => a.order - b.order);
  return (
    ordered.find((p) => !completed.has(p.phaseId)) ??
    ordered.find((p) => p.ringSkillIds.some((id) => !records.get(id)?.mastered)) ??
    ordered.at(-1) ??
    null
  );
}

export type SkillStatus = 'NOT_YET' | 'FINISHED' | 'MASTERED';

/** What the learner has shown for one skill, as decided by the server. */
export interface SkillRecord {
  /** At least one correct answer for the skill in an assessment. */
  readonly finished: boolean;
  readonly attempted?: boolean;
  /** The server's mastery decision (BKT mastery at or above the configured threshold). */
  readonly mastered: boolean;
}

export type SkillRecords = ReadonlyMap<string, SkillRecord>;

/** Skill records from the signed-in learner's stored progress. */
export function skillRecordsFromProgress(
  skills: readonly SkillProgressV1[],
): Map<string, SkillRecord> {
  return new Map(
    skills.map((skill) => [
      skill.knowledgeComponentId,
      {
        attempted: skill.attempts > 0,
        finished: skill.correct > 0 || skill.meetsMasteryThreshold,
        mastered: skill.meetsMasteryThreshold,
      },
    ]),
  );
}

/** The records after one answer, from the server's trace of that answer. */
export function withTrace(records: SkillRecords, trace: TutoringTraceV2): Map<string, SkillRecord> {
  const next = new Map(records);
  const before = records.get(trace.knowledgeComponentId);
  next.set(trace.knowledgeComponentId, {
    attempted: true,
    finished: (before?.finished ?? false) || trace.responseStatus === 'SCORED_CORRECT',
    mastered: trace.masteryThresholdStatus === 'MEETS_THRESHOLD',
  });
  return next;
}

export interface RingSegment {
  readonly key: string;
  readonly label: string;
  readonly status: SkillStatus;
}

export interface PhaseRing {
  readonly segments: readonly RingSegment[];
  /** Orientation watched, or every skill of the phase mastered. */
  readonly complete: boolean;
}

/**
 * The ring of one phase. An orientation phase (no scored skill) has one segment, finished
 * once it has been watched to the end.
 */
export function phaseRing(
  phase: LearningPhaseV2,
  records: SkillRecords,
  completedPhaseIds: ReadonlySet<string>,
  labels: Readonly<Record<string, string>>,
): PhaseRing {
  if (phase.ringSkillIds.length === 0) {
    const watched = completedPhaseIds.has(phase.phaseId);
    return {
      segments: [
        { key: phase.phaseId, label: 'Watch to the end', status: watched ? 'FINISHED' : 'NOT_YET' },
      ],
      complete: watched,
    };
  }
  const segments = phase.ringSkillIds.map((id): RingSegment => {
    const record = records.get(id);
    return {
      key: id,
      label: labels[id] ?? id,
      status: record?.mastered ? 'MASTERED' : record?.finished ? 'FINISHED' : 'NOT_YET',
    };
  });
  return { segments, complete: segments.every((s) => s.status === 'MASTERED') };
}

export const STATUS_WORDS: Readonly<Record<SkillStatus, string>> = {
  NOT_YET: 'not yet',
  FINISHED: 'finished',
  MASTERED: 'mastered',
};

/**
 * SVG path of segment `index` of `count` on a ring, clockwise from the top, with a gap of
 * `gapDegrees` between neighbouring segments (none for a single segment, a whole circle).
 */
export function segmentPath(
  index: number,
  count: number,
  radius: number,
  centre: number,
  gapDegrees: number,
): string {
  const point = (degrees: number) => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    const x = centre + radius * Math.cos(radians);
    const y = centre + radius * Math.sin(radians);
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  };
  if (count <= 1) {
    // Two half circles: a single arc cannot start and end at the same point.
    return `M ${point(0)} A ${radius} ${radius} 0 1 1 ${point(180)} A ${radius} ${radius} 0 1 1 ${point(360)}`;
  }
  const span = 360 / count;
  const start = index * span + gapDegrees / 2;
  const end = (index + 1) * span - gapDegrees / 2;
  const large = end - start > 180 ? 1 : 0;
  return `M ${point(start)} A ${radius} ${radius} 0 ${large} 1 ${point(end)}`;
}
