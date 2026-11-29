import { useEffect, useState } from 'react';

import type {
  AccountUserV1,
  LearningPhaseV2,
  LessonExecutionScope,
  LessonSessionV2,
  ProgressV1,
  WalkthroughV2,
} from '@ufuq/contracts';

import { AnalyticsPage, ProgressPage, SignInDialog } from './account/AccountPages.js';
import {
  ApiError,
  completePhase,
  createDevelopmentLearner,
  createLesson,
  createWalkthrough,
  currentUser,
  getProgress,
  listDatasets,
  logout,
} from './api.js';
import { ExplorerPage } from './explorer/ExplorerPage.js';
import { LessonView } from './lesson/LessonView.js';
import { WalkthroughView } from './lesson/WalkthroughView.js';
import { scenarioForPractice } from './lesson/learning-path.js';

type Choice = {
  readonly datasetId: string;
  readonly scenarioId: string;
  readonly scope: LessonExecutionScope;
  /** The learning-path phase, absent for a lesson on the chosen scenario. */
  readonly phaseId?: string;
};
type Screen =
  | { readonly kind: 'SKY' }
  | { readonly kind: 'WALKTHROUGH'; readonly walkthrough: WalkthroughV2; readonly choice: Choice }
  | { readonly kind: 'LESSON'; readonly lesson: LessonSessionV2 }
  | { readonly kind: 'PROGRESS' }
  | { readonly kind: 'ANALYTICS' };

/**
 * The sky explorer is the first page (report UC-102). A lesson opens from its top bar:
 * first the taught walkthrough, then the assessment, whose support follows the learner's
 * BKT mastery (report section 2.5.4). A signed-in account (UC-101) keeps its mastery in
 * the database; without accounts, an in-memory development learner (IMP-016) is used.
 */
export function App() {
  const [user, setUser] = useState<AccountUserV1 | null>(null);
  const [accountsAvailable, setAccountsAvailable] = useState(false);
  const [developmentLearner, setDevelopmentLearner] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: 'SKY' });
  const [signingIn, setSigningIn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [lastChoice, setLastChoice] = useState<Choice | null>(null);
  const [checked, setChecked] = useState(false);
  const [progress, setProgress] = useState<ProgressV1 | null>(null);
  const [localCompletedPhases, setLocalCompletedPhases] = useState<readonly string[]>([]);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    void currentUser().then((me) => {
      setAccountsAvailable(me !== 'UNAVAILABLE');
      setUser(me === 'UNAVAILABLE' ? null : me);
      setChecked(true);
    });
    listDatasets()
      .then((response) => {
        if (!response.developmentIdentityEnabled) return undefined;
        return createDevelopmentLearner().then((learner) =>
          setDevelopmentLearner(learner.learnerId),
        );
      })
      .catch(() => undefined);
  }, []);

  // With accounts, lessons belong to the signed-in account; the in-memory development
  // learner is only for servers without a database.
  const learnerId = user?.learnerId ?? (accountsAvailable ? null : developmentLearner);

  // The rings follow the account's mastery; refreshed whenever the sky page is shown.
  useEffect(() => {
    if (!user || screen.kind !== 'SKY') return;
    let active = true;
    getProgress()
      .then((next) => active && setProgress(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, screen.kind]);

  const startPhase = (choice: {
    readonly datasetId: string;
    readonly scope: LessonExecutionScope;
    readonly phase: LearningPhaseV2;
  }) => {
    const scenarioId = scenarioForPractice(choice.phase);
    if (!scenarioId) return;
    setStarting(true);
    startLesson({
      datasetId: choice.datasetId,
      scenarioId,
      scope: choice.scope,
      phaseId: choice.phase.phaseId,
    })
      .catch((caught: unknown) =>
        window.alert(caught instanceof ApiError ? caught.message : 'The phase could not start.'),
      )
      .finally(() => setStarting(false));
  };

  const startLesson = async (choice: Choice) => {
    setLastChoice(choice);
    const walkthrough = await createWalkthrough(
      choice.datasetId,
      choice.scenarioId,
      choice.scope,
      choice.phaseId,
    );
    setScreen({ kind: 'WALKTHROUGH', walkthrough, choice });
  };

  const startAssessment = async (choice: Choice) => {
    if (!learnerId) return;
    setStarting(true);
    try {
      const lesson = await createLesson(
        choice.datasetId,
        choice.scenarioId,
        choice.scope,
        learnerId,
        choice.phaseId,
      );
      setScreen({ kind: 'LESSON', lesson });
    } catch (caught) {
      window.alert(caught instanceof ApiError ? caught.message : 'The lesson could not start.');
    } finally {
      setStarting(false);
    }
  };

  const finishOrientation = async (choice: Choice) => {
    const phaseId = choice.phaseId;
    if (phaseId) {
      setLocalCompletedPhases((prev) => (prev.includes(phaseId) ? prev : [...prev, phaseId]));
      if (learnerId) {
        try {
          const result = await completePhase(phaseId, user ? null : learnerId);
          setLocalCompletedPhases(result.completedPhaseIds);
        } catch {
          // Keep local completion marker even if the optional persistence call fails.
        }
      }
    }
    setScreen({ kind: 'SKY' });
  };

  const compareWalkthroughSky = async (choice: Choice, nextScenarioId: string) => {
    setComparing(true);
    try {
      const nextChoice: Choice = { ...choice, scenarioId: nextScenarioId };
      const walkthrough = await createWalkthrough(
        nextChoice.datasetId,
        nextChoice.scenarioId,
        nextChoice.scope,
        nextChoice.phaseId,
      );
      setLastChoice(nextChoice);
      setScreen({ kind: 'WALKTHROUGH', walkthrough, choice: nextChoice });
    } catch (caught) {
      window.alert(
        caught instanceof ApiError ? caught.message : 'Could not switch to the paired sky.',
      );
    } finally {
      setComparing(false);
    }
  };

  const accountSlot = !checked ? null : accountsAvailable ? (
    user ? (
      <div className="account-menu" role="group" aria-label="Account">
        <span className="chip" title={user.email}>
          {user.name}
          {user.role === 'ADMIN' ? ' · Admin' : ''}
        </span>
        <button type="button" className="secondary" onClick={() => setScreen({ kind: 'PROGRESS' })}>
          My progress
        </button>
        {user.role === 'ADMIN' && (
          <button
            type="button"
            className="secondary"
            onClick={() => setScreen({ kind: 'ANALYTICS' })}
          >
            Analytics
          </button>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            void logout().then(() => setUser(null));
          }}
        >
          Sign out
        </button>
      </div>
    ) : (
      <button type="button" className="primary account-signin" onClick={() => setSigningIn(true)}>
        Sign in / Register
      </button>
    )
  ) : (
    <button
      type="button"
      className="secondary"
      disabled
      title="Accounts need the database: start the API with UFUQ_MYSQL_URL (npm run preview:review does)."
    >
      Sign in
    </button>
  );

  return (
    <>
      <div hidden={screen.kind !== 'SKY'} className="page">
        <ExplorerPage
          learnerId={learnerId}
          onStartLesson={startLesson}
          onRequireSignIn={() => setSigningIn(true)}
          accountSlot={accountSlot}
          learningPath={{
            skills: (user && progress?.skills) || [],
            threshold: progress?.masteryThreshold ?? null,
            completedPhaseIds: [
              ...new Set([
                ...(user ? (progress?.completedPhaseIds ?? []) : []),
                ...localCompletedPhases,
              ]),
            ],
            sessions: (user && progress?.sessions) || [],
            signedIn: user !== null,
            busy: starting,
            onStartPhase: startPhase,
          }}
        />
        {checked && accountsAvailable && screen.kind === 'SKY' && !user && (
          <aside className="signin-callout" aria-label="Account">
            <p>
              <strong>Welcome to UFUQ.</strong> Sign in or register to take lessons and keep your
              progress.
            </p>
            <button type="button" className="primary" onClick={() => setSigningIn(true)}>
              Sign in / Register
            </button>
          </aside>
        )}
      </div>
      {screen.kind === 'WALKTHROUGH' && (
        <WalkthroughView
          walkthrough={screen.walkthrough}
          starting={starting || !learnerId}
          comparing={comparing}
          onStartAssessment={() => void startAssessment(screen.choice)}
          onCompleteOrientation={() => void finishOrientation(screen.choice)}
          onCompareScenario={(scenarioId) => void compareWalkthroughSky(screen.choice, scenarioId)}
          onExit={() => setScreen({ kind: 'SKY' })}
        />
      )}
      {screen.kind === 'LESSON' && (
        <LessonView lesson={screen.lesson} onExit={() => setScreen({ kind: 'SKY' })} />
      )}
      {screen.kind === 'PROGRESS' && (
        <ProgressPage
          onBack={() => setScreen({ kind: 'SKY' })}
          onStartLesson={() =>
            lastChoice ? void startLesson(lastChoice) : setScreen({ kind: 'SKY' })
          }
        />
      )}
      {screen.kind === 'ANALYTICS' && <AnalyticsPage onBack={() => setScreen({ kind: 'SKY' })} />}
      {signingIn && (
        <SignInDialog
          onClose={() => setSigningIn(false)}
          onSignedIn={(signedIn) => {
            setUser(signedIn);
            setSigningIn(false);
          }}
        />
      )}
    </>
  );
}
