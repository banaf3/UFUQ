import { ListOrdered, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { SidePanel } from '../ui/Panel.js';

/**
 * The bar over a lesson: leave, which phase this is (it opens the whole path), and the sky
 * in use. The technical fixture shows its scenario as plain text.
 */
export function LessonHeader({
  title,
  phaseLine,
  skyLabel,
  journey = null,
  technical,
  onExit,
  children,
}: {
  readonly title: string;
  readonly phaseLine: string;
  /** The city and night, or the fixture's scenario name. */
  readonly skyLabel: string;
  /** The learning path, opened from the phase button. */
  readonly journey?: ((close: () => void) => ReactNode) | null;
  readonly technical: boolean;
  readonly onExit: () => void;
  readonly children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="lesson-bar">
      <button
        type="button"
        className="icon-button"
        aria-label="Back to the sky"
        title="Back to the sky"
        onClick={onExit}
      >
        <X aria-hidden="true" />
      </button>
      <div className="lesson-title">
        <p>{phaseLine}</p>
        <h1>{title}</h1>
      </div>
      {!technical && journey && (
        <SidePanel
          open={open}
          onOpenChange={setOpen}
          title="Your path to the Qibla"
          trigger={
            <button type="button" className="quiet-button phases-button">
              <ListOrdered aria-hidden="true" />
              <span>All phases</span>
            </button>
          }
        >
          {journey(() => setOpen(false))}
        </SidePanel>
      )}
      <p className="chip">{skyLabel}</p>
      {children}
    </header>
  );
}

/** Progress through a lesson: one mark per step, and the count in words. */
export function StepProgress({
  step,
  count,
  onGoTo,
}: {
  /** From 1. */
  readonly step: number;
  readonly count: number;
  /** Lets the learner go straight to a step (examples only). */
  readonly onGoTo?: (step: number) => void;
}) {
  return (
    <div className="step-progress">
      <ol>
        {Array.from({ length: count }, (_, index) => {
          const state = index + 1 < step ? 'past' : index + 1 === step ? 'here' : '';
          return (
            <li key={index} className={state}>
              {onGoTo ? (
                <button
                  type="button"
                  aria-label={`Go to step ${index + 1}`}
                  aria-current={state === 'here' ? 'step' : undefined}
                  onClick={() => onGoTo(index + 1)}
                />
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ol>
      <p>
        Step {step} of {count}
      </p>
    </div>
  );
}
