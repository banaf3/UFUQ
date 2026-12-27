import { AlertDialog } from 'radix-ui';
import { useState } from 'react';

import { ApiError, resetProgress } from '../api.js';

/** Asks once, then deletes the signed-in learner's own progress and nothing else. */
export function ResetProgressDialog({
  onClose,
  onReset,
}: {
  readonly onClose: () => void;
  readonly onReset: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = async () => {
    setBusy(true);
    setError(null);
    try {
      await resetProgress();
      onReset();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The server could not be reached.');
      setBusy(false);
    }
  };
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="scrim" />
        <AlertDialog.Content className="dialog reset-dialog">
          <AlertDialog.Title>Reset your progress?</AlertDialog.Title>
          <AlertDialog.Description>
            This deletes your answers, your skill levels and your finished phases, and you start
            again from phase 1. Your account stays. It cannot be undone.
          </AlertDialog.Description>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-buttons">
            <AlertDialog.Cancel className="secondary" disabled={busy}>
              Keep my progress
            </AlertDialog.Cancel>
            <button type="button" className="danger" disabled={busy} onClick={() => void reset()}>
              {busy ? 'Resetting…' : 'Reset progress'}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
