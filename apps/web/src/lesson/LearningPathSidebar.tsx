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
 * phase. The narrow rail expands for details. The technical fixture keeps its test controls.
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
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(() => technical && initiallyOpen());
  if (phases.length === 0) return null;
  const ordered = [...phases].sort((a, b) => a.order - b.order);
  const suggestion = suggestedPhase(ordered, rings.records, rings.completedPhaseIds);
  if (!technical) {
    const done = ordered.filter((p) => rings.completedPhaseIds.has(p.phaseId)).length;
    const skillIds = [...new Set(ordered.flatMap((p) => p.ringSkillIds))].sort();
    const mastered = skillIds.filter((id) => rings.records.get(id)?.mastered).length;
    const active = ordered.find((p) => p.phaseId === currentPhaseId);
    const allDone = done === ordered.length;
    const recommendation =
      compact && active && (!rings.completedPhaseIds.has(active.phaseId) || active === suggestion)
        ? null
        : suggestion;
    const start = (phase: LearningPhaseV2) => {
      if (compact && !expanded && window.matchMedia('(max-width:1080px)').matches) {
        setExpanded(true);
        return;
      }
      setExpanded(false);
      onStartPhase(phase);
    };
    return (
      <nav
        className={`course-path${expanded ? ' expanded' : ''}`}
        aria-label="Learning path"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setExpanded(false);
        }}
      >
        <header>
          <button
            type="button"
            className="rail-toggle"
            aria-label={expanded ? 'Close progress' : 'Show progress'}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              '×'
            ) : (
              <svg
                width="23"
                height="23"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M9 5h12M9 12h12M9 19h12M2 5l2 2 3-4M2 12l2 2 3-4M2 19h4" />
              </svg>
            )}
          </button>
          <strong>Learning path</strong>
          <span className="phase-count" aria-live="polite">
            {done}/{ordered.length}
            <span> complete</span>
          </span>
        </header>
        <ol>
          {ordered.map((phase) => {
            const ring = phaseRing(phase, rings.records, rings.completedPhaseIds, rings.labels);
            const complete = rings.completedPhaseIds.has(phase.phaseId);
            const current = compact && phase === active;
            const next = phase === recommendation;
            const status = current
              ? 'Now'
              : !phase.scenarioIds.length
                ? 'Unavailable'
                : next
                  ? allDone
                    ? mastered === skillIds.length
                      ? 'Repeat'
                      : 'Review'
                    : done === 0
                      ? 'Start →'
                      : 'Next →'
                  : complete
                    ? 'Done'
                    : '';
            const title = phase.title;
            return (
              <li key={phase.phaseId}>
                <button
                  type="button"
                  className={`course-step${current ? ' active' : ''}${next ? ' suggested' : ''}${complete ? ' done' : ''}`}
                  aria-label={`Phase ${phase.order}: ${title}. ${status} ${complete ? 'Completed' : ''}`}
                  aria-current={current ? 'step' : undefined}
                  disabled={busy || !phase.scenarioIds.length}
                  title={current ? 'Current phase' : phase.goal}
                  onClick={() => {
                    if (!current) start(phase);
                    else if (window.matchMedia('(max-width:1080px)').matches)
                      setExpanded(!expanded);
                  }}
                >
                  <span className="step-orbit">
                    <PhaseRingIcon segments={ring.segments} complete={false} order={phase.order} />
                    {complete && <i aria-hidden="true">✓</i>}
                  </span>
                  <span className="step-text">
                    {title}
                    {status && <small>{status}</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          className="rail-summary"
          aria-label="Show skill progress"
          onClick={() => setExpanded(true)}
        >
          <span>
            {mastered}/{skillIds.length}
          </span>
          skills
          {recommendation && (
            <small>
              {allDone ? 'Review' : 'Next'}
              <b>{recommendation.order}</b>
            </small>
          )}
        </button>
        <div className="path-details">
          <h2>
            Skills{' '}
            <span>
              {mastered}/{skillIds.length} mastered
            </span>
          </h2>
          {skillIds.map((id) => {
            const record = rings.records.get(id);
            const relevant =
              (compact ? active : suggestion)?.ringSkillIds.includes(id) || record?.attempted;
            const practice = ordered.find(
              (phase) => phase.scenarioIds.length && phase.ringSkillIds.includes(id),
            );
            const selectable = !compact && !!practice;
            const Row = selectable ? 'button' : 'div';
            return (
              <Row
                key={id}
                {...(selectable && practice
                  ? {
                      type: 'button' as const,
                      disabled: busy,
                      title: `Practise in phase ${practice.order}: ${practice.title}`,
                      onClick: () => start(practice),
                    }
                  : {})}
                className={`path-skill${record?.mastered ? ' mastered' : relevant ? ' priority' : ''}`}
              >
                <span>{rings.labels[id] ?? 'Practice'}</span>
                <small>
                  {record?.mastered
                    ? 'Mastered'
                    : record?.finished
                      ? 'Correct · practise'
                      : record?.attempted
                        ? 'Practise'
                        : 'Not tried'}
                </small>
              </Row>
            );
          })}
          <p>
            {rings.note ??
              (compact
                ? expanded
                  ? 'Choosing another phase leaves this activity.'
                  : 'Only assessment answers update skills.'
                : 'A check marks a completed phase. Select a skill to practise it again.')}
          </p>
        </div>
      </nav>
    );
  }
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
      className={`learning-path technical${open ? '' : ' collapsed'}${compact ? ' compact' : ''}`}
      aria-label="Learning path"
    >
      <button type="button" className="learning-path-toggle" aria-expanded={open} onClick={toggle}>
        {open ? 'Phases ‹' : 'Phases ›'}
      </button>
      {open && (
        <ol>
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
                    onStartPhase(phase);
                  }}
                >
                  <PhaseRingIcon
                    segments={ring.segments}
                    complete={ring.complete}
                    order={phase.order}
                  />
                  <span className="phase-text">
                    <span className="phase-title">{phase.title}</span>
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
            Finished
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
