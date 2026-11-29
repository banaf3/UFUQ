import { useEffect, useState } from 'react';

import type {
  AccountUserV1,
  DatasetSummaryV2,
  LearningPhaseV2,
  LessonExecutionScope,
  LessonSessionV2,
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
  listDatasets,
  logout,
} from './api.js';
import { ExplorerPage } from './explorer/ExplorerPage.js';
import { LearningPathSidebar } from './lesson/LearningPathSidebar.js';
import { LessonView } from './lesson/LessonView.js';
import { WalkthroughView } from './lesson/WalkthroughView.js';
import { nextPhase, scenarioForPractice } from './lesson/learning-path.js';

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
  | { readonly kind: 'LESSON'; readonly lesson: LessonSessionV2; readonly choice: Choice }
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
  const [datasets, setDatasets] = useState<readonly DatasetSummaryV2[]>([]);
  const [comparing, setComparing] = useState(false);
  // Each opened lesson gets a fresh walkthrough (step 1); comparing skies keeps the step.
  const [opened, setOpened] = useState(0);

  useEffect(() => {
    void currentUser().then((me) => {
      setAccountsAvailable(me !== 'UNAVAILABLE');
      setUser(me === 'UNAVAILABLE' ? null : me);
      setChecked(true);
    });
    listDatasets()
      .then((response) => {
        setDatasets(response.datasets);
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
    setOpened((n) => n + 1);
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
      setScreen({ kind: 'LESSON', lesson, choice });
    } catch (caught) {
      window.alert(caught instanceof ApiError ? caught.message : 'The lesson could not start.');
    } finally {
      setStarting(false);
    }
  };

  /** The phases of the choice's dataset, and the one after the choice's phase. */
  const phasesOf = (choice: Choice | null) =>
    datasets.find((d) => d.datasetId === choice?.datasetId)?.learningPath ?? [];
  const currentPhaseId = lastChoice?.phaseId ?? null;
  const following = nextPhase(phasesOf(lastChoice), currentPhaseId);

  /** Opens another phase from the phase list or the next-phase button. */
  const openPhase = (choice: Choice, phase: LearningPhaseV2) =>
    startPhase({ datasetId: choice.datasetId, scope: choice.scope, phase });

  /** The orientation phase has no assessment: record it as done, then go on. */
  const finishOrientation = async (choice: Choice) => {
    if (choice.phaseId && learnerId) {
      try {
        await completePhase(choice.phaseId, user ? null : learnerId);
      } catch {
        // The record is optional; the learner goes on either way.
      }
    }
    const next = nextPhase(phasesOf(choice), choice.phaseId ?? null);
    if (next) openPhase(choice, next);
    else setScreen({ kind: 'SKY' });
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
            currentPhaseId,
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
          key={opened}
          walkthrough={screen.walkthrough}
          starting={starting || !learnerId}
          comparing={comparing}
          onStartAssessment={() => void startAssessment(screen.choice)}
          onCompleteOrientation={() => void finishOrientation(screen.choice)}
          nextPhaseTitle={following?.title ?? null}
          onCompareScenario={(scenarioId) => void compareWalkthroughSky(screen.choice, scenarioId)}
          onExit={() => setScreen({ kind: 'SKY' })}
        />
      )}
      {screen.kind === 'LESSON' && (
        <LessonView
          lesson={screen.lesson}
          onExit={() => setScreen({ kind: 'SKY' })}
          nextPhaseTitle={following?.title ?? null}
          onNextPhase={() => following && openPhase(screen.choice, following)}
        />
      )}
      {(screen.kind === 'WALKTHROUGH' || screen.kind === 'LESSON') && screen.choice.phaseId && (
        <LearningPathSidebar
          phases={phasesOf(screen.choice)}
          currentPhaseId={screen.choice.phaseId}
          compact
          busy={starting || comparing}
          onStartPhase={(phase) => openPhase(screen.choice, phase)}
        />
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
