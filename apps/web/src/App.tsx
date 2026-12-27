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
  getProgress,
  listDatasets,
  logout,
} from './api.js';
import { ExplorerPage } from './explorer/ExplorerPage.js';
import { LearningPathSidebar } from './lesson/LearningPathSidebar.js';
import { LessonView } from './lesson/LessonView.js';
import { WalkthroughView } from './lesson/WalkthroughView.js';
import {
  nextPhase,
  scenarioForPractice,
  suggestedPhase,
  type SkillRecords,
  skillRecordsFromProgress,
  withTrace,
} from './lesson/learning-path.js';

type Choice = {
  readonly datasetId: string;
  readonly scenarioId: string;
  readonly scope: LessonExecutionScope;
  /** The learning-path phase, absent for a lesson on the chosen scenario. */
  readonly phaseId?: string;
};
/** The phase-ring records of one learner (null owner: the development learner). */
interface RingState {
  readonly owner: string | null;
  readonly records: SkillRecords;
  readonly completedPhaseIds: ReadonlySet<string>;
}
const EMPTY_RINGS: RingState = { owner: null, records: new Map(), completedPhaseIds: new Set() };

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
  // The phase rings: per-skill records and watched orientation phases. A signed-in account
  // reloads them from its stored progress; every answer updates them from its trace at once.
  // The records belong to one learner: another account (or signing out) sees empty rings.
  const [progressError, setProgressError] = useState(false);
  const [ringState, setRingState] = useState<RingState>(EMPTY_RINGS);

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

  const ringOwner = user?.learnerId ?? null;
  const ownRings = ringState.owner === ringOwner ? ringState : { ...EMPTY_RINGS, owner: ringOwner };
  const updateRings = (change: (current: RingState) => Partial<RingState>) =>
    setRingState((previous) => {
      const current =
        previous.owner === ringOwner ? previous : { ...EMPTY_RINGS, owner: ringOwner };
      return { ...current, ...change(current) };
    });

  // The stored progress of a signed-in account, reloaded whenever the screen changes.
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    if (screen.kind === 'LESSON') return undefined;
    getProgress()
      .then((progress) => {
        if (!active) return;
        setProgressError(false);
        setRingState({
          owner: user.learnerId,
          records: skillRecordsFromProgress(progress.skills),
          completedPhaseIds: new Set(progress.completedPhaseIds ?? []),
        });
      })
      .catch(() => {
        if (active) setProgressError(true);
      });
    return () => {
      active = false;
    };
  }, [user, screen.kind]);

  const rings = {
    records: ownRings.records,
    completedPhaseIds: ownRings.completedPhaseIds,
    note:
      user && progressError
        ? 'Couldn’t refresh progress. Reload to try again.'
        : accountsAvailable && !user
          ? 'Sign in to keep your progress.'
          : !accountsAvailable
            ? 'Progress is kept only until the page is reloaded.'
            : null,
  };

  const [pendingPhase, setPendingPhase] = useState<{
    datasetId: string;
    scope: LessonExecutionScope;
    phase: LearningPhaseV2;
  } | null>(null);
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
    const walkthrough = await createWalkthrough(
      choice.datasetId,
      choice.scenarioId,
      choice.scope,
      choice.phaseId,
    );
    setLastChoice(choice);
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

  const suggested = suggestedPhase(
    phasesOf(lastChoice),
    ownRings.records,
    ownRings.completedPhaseIds,
  );
  const afterAssessment =
    lastChoice?.scope === 'SYNTHETIC_TECHNICAL_FIXTURE'
      ? following
      : suggested?.phaseId === currentPhaseId
        ? null
        : suggested;

  /** Opens another phase from the phase list or the next-phase button. */
  const openPhase = (choice: Choice, phase: LearningPhaseV2) =>
    startPhase({ datasetId: choice.datasetId, scope: choice.scope, phase });

  /** The orientation phase has no assessment: record it as done, then go on. */
  const finishOrientation = async (choice: Choice) => {
    const phaseId = choice.phaseId;
    if (phaseId && learnerId) {
      setStarting(true);
      try {
        const saved = await completePhase(phaseId, user ? null : learnerId);
        updateRings((current) => ({
          completedPhaseIds: new Set([...current.completedPhaseIds, ...saved.completedPhaseIds]),
        }));
      } catch {
        window.alert('Your progress could not be saved. Try the next phase button again.');
        return;
      } finally {
        setStarting(false);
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
            void logout().then(() => {
              setUser(null);
              setLastChoice(null);
              setRingState(EMPTY_RINGS);
            });
          }}
        >
          Sign out
        </button>
      </div>
    ) : (
      <button type="button" className="secondary account-signin" onClick={() => setSigningIn(true)}>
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
            rings,
            busy: starting,
            onStartPhase: (choice) => {
              if (learnerId) startPhase(choice);
              else {
                setPendingPhase(choice);
                setSigningIn(true);
              }
            },
          }}
        />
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
          key={screen.lesson.lessonId}
          lesson={screen.lesson}
          labels={datasets.find((d) => d.datasetId === screen.choice.datasetId)?.skillLabels ?? {}}
          starting={starting}
          onRepeat={() => void startAssessment(screen.choice)}
          onReview={() => {
            setStarting(true);
            void startLesson(screen.choice)
              .catch(() => window.alert('The example could not open. Please try again.'))
              .finally(() => setStarting(false));
          }}
          onExit={() => setScreen({ kind: 'SKY' })}
          nextPhaseTitle={afterAssessment?.title ?? null}
          onNextPhase={() => afterAssessment && openPhase(screen.choice, afterAssessment)}
          onAnswered={(result) => {
            const trace = result.trace;
            const id = screen.choice.phaseId;
            if (trace)
              updateRings((current) => ({
                records: withTrace(current.records, trace),
                completedPhaseIds:
                  result.completed && id
                    ? new Set([...current.completedPhaseIds, id])
                    : current.completedPhaseIds,
              }));
          }}
        />
      )}
      {(screen.kind === 'WALKTHROUGH' || screen.kind === 'LESSON') && screen.choice.phaseId && (
        <LearningPathSidebar
          phases={phasesOf(screen.choice)}
          currentPhaseId={screen.choice.phaseId}
          compact
          technical={screen.choice.scope === 'SYNTHETIC_TECHNICAL_FIXTURE'}
          busy={starting || comparing}
          rings={{
            ...rings,
            labels:
              datasets.find((d) => d.datasetId === screen.choice.datasetId)?.skillLabels ?? {},
          }}
          onStartPhase={(phase) => openPhase(screen.choice, phase)}
        />
      )}
      {screen.kind === 'PROGRESS' && <ProgressPage onBack={() => setScreen({ kind: 'SKY' })} />}
      {screen.kind === 'ANALYTICS' && <AnalyticsPage onBack={() => setScreen({ kind: 'SKY' })} />}
      {signingIn && (
        <SignInDialog
          onClose={() => {
            setSigningIn(false);
            setPendingPhase(null);
          }}
          onSignedIn={(signedIn) => {
            setUser(signedIn);
            if (pendingPhase) {
              startPhase(pendingPhase);
              setPendingPhase(null);
            }
            setSigningIn(false);
          }}
        />
      )}
    </>
  );
}
