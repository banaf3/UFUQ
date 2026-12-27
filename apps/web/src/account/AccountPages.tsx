import { Dialog } from 'radix-ui';
import { useEffect, useState, type FormEvent } from 'react';

import type { AccountUserV1, ProgressV1 } from '@ufuq/contracts';

import { getProgress, login, register } from '../api.js';
import { message, when } from './format.js';

const SCAFFOLD_TEXT = {
  GUIDED: 'Full help',
  FADING: 'Lines only',
  INDEPENDENT: 'No help',
} as const;

/** Sign in or register (report UC-101). */
export function SignInDialog({
  onSignedIn,
  onClose,
  reason = null,
}: {
  /** Why an account is needed now. */
  reason?: string | null;
  onSignedIn: (user: AccountUserV1) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSignedIn(
        mode === 'login' ? await login(email, password) : await register(name, email, password),
      );
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className="dialog" aria-describedby={undefined}>
          <form className="account-form" onSubmit={(event) => void submit(event)}>
            <Dialog.Title>{mode === 'login' ? 'Sign in' : 'Create an account'}</Dialog.Title>
            {reason && <p>{reason}</p>}
            {mode === 'register' && (
              <label className="form-field">
                <span>Name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </label>
            )}
            <label className="form-field">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                maxLength={100}
              />
            </label>
            <label className="form-field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                maxLength={64}
              />
              {mode === 'register' && <small>8 to 64 characters.</small>}
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-buttons">
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
              }}
            >
              {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The learner's own progress (report UC-104). */
export function ProgressPage({ onBack, onReset }: { onBack: () => void; onReset: () => void }) {
  const [progress, setProgress] = useState<ProgressV1 | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getProgress().then(setProgress, (caught: unknown) => setError(message(caught)));
  }, []);
  const empty = progress !== null && progress.attempts.length === 0;
  return (
    <main className="account-page" aria-labelledby="progress-title">
      <header className="account-header">
        <h1 id="progress-title">My progress</h1>
        <button type="button" className="secondary" onClick={onBack}>
          Back to the sky
        </button>
      </header>
      {error && (
        <p className="error" role="alert">
          {error} Refresh the page or try again later.
        </p>
      )}
      {!progress && !error && <p>Loading…</p>}
      {empty && (
        <section className="empty">
          <p>No data available yet. Your answers will appear here after your first questions.</p>
          <button type="button" className="primary" onClick={onBack}>
            Choose a phase
          </button>
        </section>
      )}
      {progress && (
        <>
          <p className="hint">
            A skill is mastered only after you answer it correctly on your first try without any
            help. Once you get a skill right with help, its next question comes without. Only your
            first try at a question counts. A miss in a later phase can also lower the skill it
            builds on, such as finding al-Jady when you look for True North.
          </p>
          <table className="data-table" aria-label="Skills">
            <thead>
              <tr>
                <th scope="col">Skill</th>
                <th scope="col">Progress</th>
                <th scope="col">Next question</th>
                <th scope="col">Correct answers</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {progress.skills.map((skill) => (
                <tr key={skill.knowledgeComponentId}>
                  <th scope="row">{skill.name}</th>
                  <td>
                    {skill.mastered
                      ? 'Mastered'
                      : skill.correct > 0
                        ? skill.nextWithoutHelp
                          ? 'Correct with help'
                          : 'Answered correctly'
                        : skill.attempts
                          ? 'Keep practising'
                          : 'Not tried'}
                  </td>
                  <td>{skill.nextWithoutHelp ? 'Without help' : 'With help'}</td>
                  <td>
                    {skill.correct} of {skill.attempts}
                  </td>
                  <td>{when(skill.lastUpdated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {progress.attempts.length > 0 && (
            <>
              <h2>Recent answers</h2>
              <table className="data-table" aria-label="Recent answers">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Skill</th>
                    <th scope="col">Result</th>
                    <th scope="col">Help shown</th>
                  </tr>
                </thead>
                <tbody>
                  {progress.attempts.map((attempt) => (
                    <tr key={`${attempt.time}-${attempt.stepId}`}>
                      <td>{when(attempt.time)}</td>
                      <td>
                        {progress.skills.find(
                          (skill) => skill.knowledgeComponentId === attempt.knowledgeComponentId,
                        )?.name ?? 'Practice'}
                      </td>
                      <td>
                        {attempt.responseStatus === 'SCORED_CORRECT'
                          ? 'Correct'
                          : attempt.responseStatus === 'SCORED_INCORRECT'
                            ? 'Not yet'
                            : 'No pass mark'}
                      </td>
                      <td>
                        {attempt.scaffoldState
                          ? SCAFFOLD_TEXT[attempt.scaffoldState as keyof typeof SCAFFOLD_TEXT]
                          : attempt.hintsShown
                            ? 'Hints'
                            : 'None'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <section className="reset-row">
            <p>Start again from phase 1. This deletes your answers and skill levels.</p>
            <button type="button" className="secondary" onClick={onReset}>
              Reset progress
            </button>
          </section>
        </>
      )}
    </main>
  );
}
