import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import type { PhaseRingData } from './LearningPathSidebar.js';
import { nextUp, phaseStatus } from './learning-path.js';
import { PhaseCircle } from './PhaseCircle.js';

interface PhaseView {
  readonly phase: LearningPhaseV2;
  readonly status: ReturnType<typeof phaseStatus>;
  readonly current: boolean;
  readonly now: boolean;
  /** Where the learner stands, in words. */
  readonly state: string;
}

function phaseViews(
  phases: readonly LearningPhaseV2[],
  rings: PhaseRingData,
  currentPhaseId: string | null,
): PhaseView[] {
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  const upNext = nextUp(ordered, rings.completedPhaseIds);
  return ordered.map((phase) => {
    const current = phase.phaseId === currentPhaseId;
    const status = phaseStatus(phase, rings.completedPhaseIds, rings.inProgressPhaseIds);
    return {
      phase,
      status,
      current,
      now: current || (currentPhaseId === null && phase === upNext),
      state: current
        ? 'You are here'
        : status === 'IN_PROGRESS'
          ? 'In progress'
          : status === 'FINISHED'
            ? 'Finished'
            : phase === upNext
              ? 'Next'
              : 'Not started',
    };
  });
}

/** The collapsed path: the circles alone. Pressing one opens the path at that phase. */
export function PhaseRail({
  phases,
  rings,
  onOpen,
}: {
  readonly phases: readonly LearningPhaseV2[];
  readonly rings: PhaseRingData;
  readonly onOpen: (phaseId: string) => void;
}) {
  return (
    <ol className="phase-rail">
      {phaseViews(phases, rings, null).map(({ phase, status, now, state }) => (
        <li key={phase.phaseId}>
          <button
            type="button"
            title={`${phase.title}: ${state.toLowerCase()}`}
            aria-label={`Phase ${phase.order}: ${phase.title}, ${state.toLowerCase()}`}
            onClick={() => onOpen(phase.phaseId)}
          >
            <PhaseCircle order={phase.order} status={status} now={now} />
          </button>
        </li>
      ))}
    </ol>
  );
}

export function PhaseList({
  phases,
  currentPhaseId = null,
  openPhaseId,
  busy,
  rings,
  onStartPhase,
}: {
  readonly phases: readonly LearningPhaseV2[];
  /** The phase open now, while learning. */
  readonly currentPhaseId?: string | null;
  /** The phase to show open at first, when it is not the next one. */
  readonly openPhaseId?: string | undefined;
  readonly busy: boolean;
  readonly rings: PhaseRingData;
  readonly onStartPhase: (phase: LearningPhaseV2) => void;
}) {
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  const upNext = nextUp(ordered, rings.completedPhaseIds);
  /** Undefined until the learner opens or closes a row; null when all are closed. */
  const [chosen, setChosen] = useState<string | null | undefined>(openPhaseId);
  const open = chosen === undefined ? (currentPhaseId ?? upNext?.phaseId ?? null) : chosen;
  const skills = [...new Set(ordered.flatMap((phase) => phase.ringSkillIds))].filter(
    (id) => rings.labels[id],
  );
  return (
    <>
      <ol className="phase-list">
        {phaseViews(phases, rings, currentPhaseId).map((view) => {
          const { phase, status, current, now, state } = view;
          const done = status === 'FINISHED';
          const practice =
            done &&
            phase.ringSkillIds.some((id) => {
              const record = rings.records.get(id);
              return record?.attempted && !record.mastered;
            });
          const expanded = phase.phaseId === open;
          const panelId = `phase-panel-${phase.phaseId}`;
          return (
            <li key={phase.phaseId} className={expanded ? 'phase-row expanded' : 'phase-row'}>
              <button
                type="button"
                className="phase-title"
                aria-expanded={expanded}
                aria-controls={panelId}
                aria-current={current ? 'step' : undefined}
                aria-label={`Phase ${phase.order}: ${phase.title}, ${state.toLowerCase()}`}
                onClick={() => setChosen(expanded ? null : phase.phaseId)}
              >
                <PhaseCircle order={phase.order} status={status} now={now} />
                <span className="phase-name">
                  {phase.title}
                  <span className={`phase-state ${status.toLowerCase()}${now ? ' now' : ''}`}>
                    {state}
                  </span>
                </span>
                <ChevronDown className="phase-chevron" aria-hidden="true" />
              </button>
              {expanded && (
                <div className="phase-panel" id={panelId}>
                  <p>{phase.goal}</p>
                  {practice && <p>Practise the skills you’re still learning.</p>}
                  {!current && (
                    <button
                      type="button"
                      className={done ? 'secondary' : 'primary'}
                      disabled={busy || !phase.scenarioIds.length}
                      onClick={() => onStartPhase(phase)}
                    >
                      {!phase.scenarioIds.length
                        ? 'Not available yet'
                        : done
                          ? practice
                            ? 'Practise again'
                            : 'Do it again'
                          : status === 'IN_PROGRESS'
                            ? 'Continue'
                            : 'Start'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {skills.length > 0 && (
        <details className="path-skills">
          <summary>Your skills</summary>
          <ul className="skill-list">
            {skills.map((id) => {
              const record = rings.records.get(id);
              return (
                <li key={id}>
                  {rings.labels[id]}
                  <span className={record?.mastered ? 'skill-state mastered' : 'skill-state'}>
                    {record?.mastered ? 'Mastered' : record?.attempted ? 'Practising' : 'Not tried'}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </>
  );
}
