import { useState } from 'react';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import { nextPhase } from './learning-path.js';

const HIDDEN_KEY = 'ufuq.phases.hidden';

function initiallyOpen(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) !== '1';
  } catch {
    return true;
  }
}

/**
 * The phases of the learning path (docs/LEARNING_PATH.md), shown beside the sky in the
 * explorer and while learning. It names the phases in order and marks the current one; it
 * shows no scores. It can be hidden (remembered on this device), and it offers the next
 * phase. Any phase can be opened; it starts with its taught walkthrough.
 */
export function LearningPathSidebar({
  phases,
  currentPhaseId = null,
  compact = false,
  busy,
  onStartPhase,
}: {
  readonly phases: readonly LearningPhaseV2[];
  /** The phase being learned now, if any. */
  readonly currentPhaseId?: string | null;
  /** While learning: titles only, beside the lesson. */
  readonly compact?: boolean;
  readonly busy: boolean;
  readonly onStartPhase: (phase: LearningPhaseV2) => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  if (phases.length === 0) return null;
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  const next = nextPhase(ordered, currentPhaseId);
  const toggle = () =>
    setOpen((was) => {
      try {
        window.localStorage.setItem(HIDDEN_KEY, was ? '1' : '0');
      } catch {
        // Storage may be unavailable (private mode); the toggle still works for this page.
      }
      return !was;
    });
  return (
    <nav
      className={`learning-path${open ? '' : ' collapsed'}${compact ? ' compact' : ''}`}
      aria-label="Learning path"
    >
      <button type="button" className="learning-path-toggle" aria-expanded={open} onClick={toggle}>
        {open ? 'Phases ‹' : 'Phases ›'}
      </button>
      {open && (
        <ol>
          {ordered.map((phase) => {
            const current = phase.phaseId === currentPhaseId;
            return (
              <li key={phase.phaseId}>
                <button
                  type="button"
                  className={`phase${current ? ' current' : ''}`}
                  disabled={busy}
                  title={phase.goal}
                  aria-current={current ? 'step' : undefined}
                  aria-label={`Phase ${phase.order}: ${phase.title}${current ? ' (current)' : ''}`}
                  onClick={() => onStartPhase(phase)}
                >
                  <span className="phase-number" aria-hidden="true">
                    {phase.order}
                  </span>
                  <span className="phase-text">
                    <span className="phase-title">{phase.title}</span>
                    {!compact && <span className="phase-goal">{phase.goal}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {open && next && (
        <button
          type="button"
          className="primary next-phase"
          disabled={busy}
          onClick={() => onStartPhase(next)}
        >
          {currentPhaseId ? 'Next phase' : 'Start'}: {next.title} →
        </button>
      )}
    </nav>
  );
}
