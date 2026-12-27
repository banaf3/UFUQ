import { Dialog, Tabs } from 'radix-ui';
import { useEffect, useState, type FormEvent } from 'react';

import type {
  AccountActionV1,
  AccountUserV1,
  AnalyticsV1,
  ManagedAccountV1,
} from '@ufuq/contracts';

import { getAccounts, getAnalytics, manageAccount } from '../api.js';
import { message, when } from './format.js';

const percent = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

const STATUS = {
  ACTIVE: 'Can sign in',
  LOCKED: 'Locked after failed sign-ins',
  BLOCKED: 'Blocked',
} as const;

/**
 * The administrator's only screen (owner request 2026-12-27): accounts and system analysis.
 * It has no lessons, and it never shows or changes one learner's answers or skills.
 */
export function AdminPage({
  user,
  onSignOut,
}: {
  readonly user: AccountUserV1;
  readonly onSignOut: () => void;
}) {
  return (
    <main className="account-page" aria-labelledby="admin-title">
      <header className="account-header">
        <h1 id="admin-title">Administration</h1>
        <p className="hint">{user.email}</p>
        <button type="button" className="secondary" onClick={onSignOut}>
          Sign out
        </button>
      </header>
      <Tabs.Root defaultValue="accounts">
        <Tabs.List className="tabs" aria-label="Administration">
          <Tabs.Trigger value="accounts">Accounts</Tabs.Trigger>
          <Tabs.Trigger value="analysis">System analysis</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="accounts" className="tab-page">
          <Accounts ownEmail={user.email} />
        </Tabs.Content>
        <Tabs.Content value="analysis" className="tab-page">
          <SystemAnalysis />
        </Tabs.Content>
      </Tabs.Root>
    </main>
  );
}

function Accounts({ ownEmail }: { readonly ownEmail: string }) {
  const [accounts, setAccounts] = useState<readonly ManagedAccountV1[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [passwordFor, setPasswordFor] = useState<ManagedAccountV1 | null>(null);
  useEffect(() => {
    getAccounts().then(
      (list) => setAccounts(list.accounts),
      (caught: unknown) => setError(message(caught)),
    );
  }, []);
  const act = async (account: ManagedAccountV1, action: AccountActionV1, result: string) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setAccounts((await manageAccount(account.userId, action)).accounts);
      setDone(`${account.email}: ${result}`);
      return true;
    } catch (caught) {
      setError(message(caught));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const wanted = search.trim().toLowerCase();
  const shown = accounts?.filter((a) => `${a.name} ${a.email}`.toLowerCase().includes(wanted));
  return (
    <>
      <label className="form-field account-search">
        <span>Find an account</span>
        <input
          type="search"
          value={search}
          placeholder="Name or email"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {error && !passwordFor && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p role="status">{done}</p>
      {!accounts && !error && <p>Loading…</p>}
      {shown?.length === 0 && <p>No account matches.</p>}
      {shown && shown.length > 0 && (
        <table className="data-table accounts-table" aria-label="Accounts">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Role</th>
              <th scope="col">Sign-in</th>
              <th scope="col">Last signed in</th>
              <th scope="col">Manage</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((account) => (
              <tr key={account.userId}>
                <th scope="row">
                  {account.name}
                  <small>{account.email}</small>
                </th>
                <td>{account.role === 'ADMIN' ? 'Administrator' : 'Learner'}</td>
                <td>{STATUS[account.status]}</td>
                <td>{account.lastSignIn ? when(account.lastSignIn) : 'Never'}</td>
                <td>
                  {account.email === ownEmail ? (
                    'This is you'
                  ) : (
                    <div className="row-actions">
                      {account.status === 'LOCKED' && (
                        <button
                          type="button"
                          className="text-button"
                          disabled={busy}
                          onClick={() => void act(account, { action: 'UNLOCK' }, 'unlocked.')}
                        >
                          Unlock
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void (account.status === 'BLOCKED'
                            ? act(account, { action: 'UNBLOCK' }, 'can sign in again.')
                            : act(account, { action: 'BLOCK' }, 'blocked and signed out.'))
                        }
                      >
                        {account.status === 'BLOCKED' ? 'Unblock' : 'Block'}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => void act(account, { action: 'SIGN_OUT' }, 'signed out.')}
                      >
                        Sign out
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => {
                          setError(null);
                          setPasswordFor(account);
                        }}
                      >
                        New password
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {passwordFor && (
        <NewPasswordDialog
          account={passwordFor}
          busy={busy}
          error={error}
          onClose={() => {
            setError(null);
            setPasswordFor(null);
          }}
          onSave={(password) =>
            void act(
              passwordFor,
              { action: 'SET_PASSWORD', password },
              'has a new password and is signed out.',
            ).then((saved) => saved && setPasswordFor(null))
          }
        />
      )}
    </>
  );
}

function NewPasswordDialog({
  account,
  busy,
  error,
  onClose,
  onSave,
}: {
  readonly account: ManagedAccountV1;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onClose: () => void;
  readonly onSave: (password: string) => void;
}) {
  const [password, setPassword] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(password);
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className="dialog">
          <form className="account-form" onSubmit={submit}>
            <Dialog.Title>New password</Dialog.Title>
            <Dialog.Description>
              For {account.email}. They are signed out everywhere and must use this password.
            </Dialog.Description>
            <label className="form-field">
              <span>New password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={64}
              />
              <small>8 to 64 characters.</small>
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-buttons">
              <button type="submit" className="primary" disabled={busy}>
                Save the password
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Read-only aggregate analytics (report UC-105). */
function SystemAnalysis() {
  const [analytics, setAnalytics] = useState<AnalyticsV1 | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getAnalytics().then(setAnalytics, (caught: unknown) => setError(message(caught)));
  }, []);
  const totals = analytics?.totals;
  const busiest = Math.max(1, ...(analytics?.attemptsByDay.map((d) => d.attempts) ?? [1]));
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!analytics && !error && <p>Loading…</p>}
      {totals && analytics && (
        <>
          {totals.attempts === 0 && <p>No activity recorded yet.</p>}
          <dl className="stat-tiles">
            {[
              ['Learners', totals.learners],
              ['Administrators', totals.administrators],
              ['Lessons started', totals.sessions],
              ['Lessons completed', totals.completedSessions],
              ['Answers', totals.attempts],
              [
                'Correct answers',
                `${totals.correctAttempts}${totals.attempts > 0 ? ` (${percent(totals.correctAttempts / totals.attempts)})` : ''}`,
              ],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h2>Skills</h2>
          <table className="data-table" aria-label="Skills across learners">
            <thead>
              <tr>
                <th scope="col">Skill</th>
                <th scope="col">Learners</th>
                <th scope="col">Mean estimated mastery</th>
                <th scope="col">Mastered by</th>
                <th scope="col">Answers (correct)</th>
              </tr>
            </thead>
            <tbody>
              {analytics.skills.map((skill) => (
                <tr key={skill.knowledgeComponentId}>
                  <th scope="row">{skill.name}</th>
                  <td>{skill.learners}</td>
                  <td>{percent(skill.meanMastery)}</td>
                  <td>{skill.learnersMastered}</td>
                  <td>
                    {skill.attempts} ({skill.correct})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Answers per day (last 14 days)</h2>
          {analytics.attemptsByDay.length === 0 ? (
            <p>No answers in the last 14 days.</p>
          ) : (
            <ul className="bars" aria-label="Answers per day">
              {analytics.attemptsByDay.map((day) => (
                <li key={day.day}>
                  <span className="bar-label">{day.day}</span>
                  <span className="bar" style={{ width: `${(100 * day.attempts) / busiest}%` }} />
                  <span>{day.attempts}</span>
                </li>
              ))}
            </ul>
          )}
          <h2>Recent system events</h2>
          <table className="data-table" aria-label="System log">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Event</th>
                <th scope="col">User</th>
                <th scope="col">Detail</th>
              </tr>
            </thead>
            <tbody>
              {analytics.recentLogs.map((log, i) => (
                <tr key={`${log.time}-${i}`}>
                  <td>{when(log.time)}</td>
                  <td>{log.eventType}</td>
                  <td>{log.userId ?? '—'}</td>
                  <td>{log.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
