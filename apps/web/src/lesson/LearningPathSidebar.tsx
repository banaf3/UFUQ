import { useState } from 'react';

import type { LearningPhaseV2, ProgressV1 } from '@ufuq/contracts';

import { nextPhaseId, phaseProgress, ringDash, type SkillMastery } from './learning-path.js';

const RADIUS = 15;

/**
 * The learning path beside the sky (docs/LEARNING_PATH.md): one ring per phase, clearly
 * separating orientation completion (Phase 1), BKT skill mastery (Phases 2-5), descriptive
 * sky-position coverage, and unaided capstone passes per helper family (Phase 6).
 */
export function LearningPathSidebar({
  phases,
  skills,
  threshold,
  completedPhaseIds,
  sessions,
  signedIn,
  busy,
  onStartPhase,
}: {
  readonly phases: readonly LearningPhaseV2[];
  readonly skills: readonly SkillMastery[];
  readonly threshold: number | null;
  readonly completedPhaseIds?: readonly string[] | undefined;
  readonly sessions?: ProgressV1['sessions'] | undefined;
  readonly signedIn: boolean;
  readonly busy: boolean;
  readonly onStartPhase: (phase: LearningPhaseV2) => void;
}) {
  const [open, setOpen] = useState(true);
  const progress = phaseProgress(phases, skills, threshold, {
    ...(completedPhaseIds ? { completedPhaseIds } : {}),
    ...(sessions ? { sessions } : {}),
  });
  const next = nextPhaseId(progress);
  if (phases.length === 0) return null;
  return (
    <nav className={`learning-path${open ? '' : ' collapsed'}`} aria-label="Learning path">
      <button
        type="button"
        className="learning-path-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? 'Learning path ‹' : '›'}
      </button>
      {open && (
        <ol>
          {progress.map(({ phase, fill, complete, untouched, mastery, statusNote }) => {
            const dash = ringDash(RADIUS, fill);
            const state = complete
              ? 'complete'
              : untouched
                ? 'not started'
                : (statusNote ?? `${Math.round(fill * 100)}% of the way to mastery`);
            return (
              <li key={phase.phaseId}>
                <button
                  type="button"
                  className={`phase${phase.phaseId === next ? ' next' : ''}${complete ? ' complete' : ''}`}
                  disabled={busy}
                  title={phase.goal}
                  aria-label={`Phase ${phase.order}: ${phase.title}, ${state}.${phase.phaseId === next ? ' Recommended next.' : ''}`}
                  data-mastery={mastery.toFixed(3)}
                  onClick={() => onStartPhase(phase)}
                >
                  <svg className="phase-ring" viewBox="0 0 40 40" aria-hidden="true">
                    <circle className="ring-track" cx="20" cy="20" r={RADIUS} />
                    <circle
                      className="ring-fill"
                      cx="20"
                      cy="20"
                      r={RADIUS}
                      strokeDasharray={dash.dashArray}
                      strokeDashoffset={dash.dashOffset}
                      transform="rotate(-90 20 20)"
                    />
                    <text x="20" y="21" textAnchor="middle" dominantBaseline="middle">
                      {complete ? '✓' : phase.order}
                    </text>
                  </svg>
                  <span className="phase-text">
                    <span className="phase-title">{phase.title}</span>
                    <span className="phase-goal">{phase.goal}</span>
                    {statusNote && <span className="phase-note">{statusNote}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {open && !signedIn && <p className="hint">Sign in to keep your progress on the rings.</p>}
    </nav>
  );
}
