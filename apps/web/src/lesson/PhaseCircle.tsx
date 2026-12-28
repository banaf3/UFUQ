import { Check } from 'lucide-react';

import type { phaseStatus } from './learning-path.js';

export function PhaseCircle({
  order,
  status,
  now = false,
}: {
  readonly order: number;
  readonly status: ReturnType<typeof phaseStatus>;
  /** The phase to do next, or the one open now. */
  readonly now?: boolean;
}) {
  return (
    <span
      className={`phase-circle ${status.toLowerCase().replace('_', '-')}${now ? ' now' : ''}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 44 44">
        <circle className={status === 'FINISHED' ? 'arc finished' : 'arc'} cx="22" cy="22" r="19" />
      </svg>
      <span className="phase-order">{order}</span>
      {status === 'FINISHED' && (
        <span className="phase-check">
          <Check />
        </span>
      )}
    </span>
  );
}
