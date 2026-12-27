import { Check } from 'lucide-react';

import { type RingSegment, segmentPath, type SkillStatus } from './learning-path.js';

const SIZE = 44;
const CENTRE = SIZE / 2;
const RADIUS = 19;
const GAP_DEGREES = 14;

/**
 * A phase as a circle: its number, with one arc for each skill. An arc turns green when the
 * skill is finished and gold when it is mastered; a finished phase carries a check, and a
 * mastered one is filled. The words beside it say the same, so colour is never alone.
 */
export function PhaseCircle({
  order,
  segments,
  status,
  now = false,
}: {
  readonly order: number;
  readonly segments: readonly RingSegment[];
  readonly status: SkillStatus;
  /** The phase to do next, or the one open now. */
  readonly now?: boolean;
}) {
  return (
    <span
      className={`phase-circle ${status.toLowerCase().replace('_', '-')}${now ? ' now' : ''}`}
      aria-hidden="true"
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {segments.map((segment, index) => (
          <path
            key={segment.key}
            className={`arc ${segment.status.toLowerCase().replace('_', '-')}`}
            d={segmentPath(index, segments.length, RADIUS, CENTRE, GAP_DEGREES)}
          />
        ))}
      </svg>
      <span className="phase-order">{order}</span>
      {status !== 'NOT_YET' && (
        <span className="phase-check">
          <Check />
        </span>
      )}
    </span>
  );
}
