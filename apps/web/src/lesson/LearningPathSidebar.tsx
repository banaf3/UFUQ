import { useState } from 'react';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import {
  nextPhase,
  phaseRing,
  type RingSegment,
  segmentPath,
  suggestedPhase,
  type SkillRecords,
  STATUS_WORDS,
} from './learning-path.js';

const HIDDEN_KEY = 'ufuq.phases.hidden';
/** Ring geometry in SVG units (viewBox 0 0 40 40). */
const RING_RADIUS = 16;
const RING_CENTRE = 20;
const RING_GAP_DEGREES = 16;

function initiallyOpen(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) !== '1';
  } catch {
    return true;
  }
}

/** What the rings show: the learner's skill records, finished orientation, skill names. */
export interface PhaseRingData {
  readonly records: SkillRecords;
  readonly completedPhaseIds: ReadonlySet<string>;
  readonly labels: Readonly<Record<string, string>>;
  /** Shown under the legend, for example when progress is not kept. */
  readonly note?: string | null;
}

const statusClass = (segment: RingSegment) =>
  `seg-${segment.status.toLowerCase().replace('_', '-')}`;

/**
 * The phase ring: one segment per skill, clockwise from the top in the order of the
 * phase's skill list. Status is shown by colour and by stroke (dashed thin, solid, solid
 * thick), and named in each segment's tooltip and in the phase button's label.
 */
function PhaseRingIcon({
  segments,
  complete,
  order,
}: {
  readonly segments: readonly RingSegment[];
  readonly complete: boolean;
  readonly order: number;
}) {
  return (
    <svg className={`phase-ring${complete ? ' complete' : ''}`} viewBox="0 0 40 40">
      {segments.map((segment, index) => (
        <path
          key={segment.key}
          className={`ring-seg ${statusClass(segment)}`}
          d={segmentPath(index, segments.length, RING_RADIUS, RING_CENTRE, RING_GAP_DEGREES)}
        >
          <title>{`${segment.label}: ${STATUS_WORDS[segment.status]}`}</title>
        </path>
      ))}
      <text x="20" y="21" textAnchor="middle" dominantBaseline="middle" aria-hidden="true">
        {complete ? '✓' : order}
      </text>
    </svg>
  );
}

/**
 * The phases of the learning path (docs/LEARNING_PATH.md), shown beside the sky in the
 * explorer and while learning. Each phase has a ring with one segment per skill it
 * assesses: not yet, finished, or mastered (no percentages). The list marks the current
 * phase, can be hidden (remembered on this device) and offers the next phase. Any phase can
 * be opened; it starts with its taught walkthrough.
 */
export function LearningPathSidebar({
  phases,
  currentPhaseId = null,
  compact = false,
  technical = false,
  busy,
  rings,
  onStartPhase,
}: {
  readonly phases: readonly LearningPhaseV2[];
  /** The phase being learned now, if any. */
  readonly currentPhaseId?: string | null;
  /** While learning: titles only, beside the lesson. */
  readonly compact?: boolean;
  readonly technical?: boolean;
  readonly busy: boolean;
  readonly rings: PhaseRingData;
  readonly onStartPhase: (phase: LearningPhaseV2) => void;
}) {
  const [open, setOpen] = useState(() => technical && initiallyOpen());
  if (phases.length === 0) return null;
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  const suggestion = suggestedPhase(ordered, rings.records, rings.completedPhaseIds);
  const next = nextPhase(ordered, currentPhaseId);
  const toggle = () =>
    setOpen((was) => {
      try {
        if (technical) window.localStorage.setItem(HIDDEN_KEY, was ? '1' : '0');
      } catch {
        // Storage may be unavailable (private mode); the toggle still works for this page.
      }
      return !was;
    });
  return (
    <nav
      className={`learning-path${technical ? ' technical' : ''}${open ? '' : ' collapsed'}${compact ? ' compact' : ''}`}
      aria-label="Learning path"
    >
      <button type="button" className="learning-path-toggle" aria-expanded={open} onClick={toggle}>
        {technical
          ? open
            ? 'Phases ‹'
            : 'Phases ›'
          : open
            ? 'Close path ×'
            : compact
              ? 'Phases'
              : 'Learn the sky →'}
      </button>
      {open && (
        <ol>
          {!technical && (
            <li className="path-intro">
              {compact
                ? 'Choose a phase to leave this activity and open its example.'
                : 'Choose a phase. Watch the example, then try it yourself.'}
            </li>
          )}
          {!technical && !compact && suggestion && (
            <li>
              <button
                className="primary suggestion"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  onStartPhase(suggestion);
                }}
              >
                Suggested · {suggestion.title} →
              </button>
            </li>
          )}
          {ordered.map((phase) => {
            const current = phase.phaseId === currentPhaseId;
            const ring = phaseRing(phase, rings.records, rings.completedPhaseIds, rings.labels);
            const skills = ring.segments
              .map((segment) => `${segment.label} ${STATUS_WORDS[segment.status]}`)
              .join(', ');
            return (
              <li key={phase.phaseId}>
                <button
                  type="button"
                  className={`phase${current ? ' current' : ''}${ring.complete ? ' complete' : ''}`}
                  disabled={busy || !phase.scenarioIds.length}
                  title={phase.goal}
                  aria-current={current ? 'step' : undefined}
                  aria-label={`Phase ${phase.order}: ${phase.title}${current ? ' (current)' : ''}. ${skills}.`}
                  onClick={() => {
                    if (!technical) setOpen(false);
                    onStartPhase(phase);
                  }}
                >
                  <PhaseRingIcon
                    segments={ring.segments}
                    complete={ring.complete}
                    order={phase.order}
                  />
                  <span className="phase-text">
                    <span className="phase-title">
                      {phase.title}
                      {!technical &&
                        phase.ringSkillIds.length === 0 &&
                        ring.complete &&
                        ' · Watched'}
                    </span>
                    {!compact && <span className="phase-goal">{phase.goal}</span>}
                    {!compact && phase.ringSkillIds.length > 0 && (
                      <span className="phase-skills" aria-hidden="true">
                        {ring.segments.map((segment) => (
                          <span
                            key={segment.key}
                            className={`phase-skill ${statusClass(segment)}`}
                            title={`${segment.label}: ${STATUS_WORDS[segment.status]}`}
                          >
                            <span className="skill-mark" />
                            {segment.label}
                            {!technical && (
                              <small>
                                {' '}
                                ·{' '}
                                {segment.status === 'FINISHED'
                                  ? 'Correct'
                                  : segment.status === 'MASTERED'
                                    ? 'Mastered'
                                    : 'To practise'}
                              </small>
                            )}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {open && (
        <div className="ring-legend" aria-label="What the ring segments mean">
          <span className="legend-item seg-not-yet">
            <span className="skill-mark" />
            Not yet
          </span>
          <span className="legend-item seg-finished">
            <span className="skill-mark" />
            {technical ? 'Finished' : 'Correct or watched'}
          </span>
          <span className="legend-item seg-mastered">
            <span className="skill-mark" />
            Mastered
          </span>
          {!compact && (
            <span className="legend-hint">
              Skills repeat across phases. A correct answer counts wherever that skill appears.
              Mastery is tracked separately.
            </span>
          )}
          {rings.note && <span className="legend-hint">{rings.note}</span>}
        </div>
      )}
      {open && next && technical && (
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
