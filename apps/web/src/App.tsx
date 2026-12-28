import { useEffect, useState } from 'react';

import type {
  AccountUserV1,
  DatasetSummaryV2,
  LearningPhaseV2,
  LessonExecutionScope,
  LessonSessionV2,
  WalkthroughV2,
} from '@ufuq/contracts';

import { AccountMenu } from './account/AccountMenu.js';
import { ResetProgressDialog } from './account/ResetProgressDialog.js';
import { ProgressPage, SignInDialog } from './account/AccountPages.js';
import { AdminPage } from './account/AdminPage.js';
import {
  ApiError,
  completePhase,
  createDevelopmentLearner,
  createLesson,
  createNight,
  createWalkthrough,
  currentUser,
  getProgress,
  listDatasets,
  logout,
} from './api.js';
import { ExplorerPage } from './explorer/ExplorerPage.js';
import { initialSkyChoice, rememberSkyChoice } from './explorer/remembered-sky.js';
import type { SkyChoice } from './explorer/sky-choice.js';
import { PhaseList } from './lesson/PhaseList.js';
import { LearningPathSidebar } from './lesson/LearningPathSidebar.js';
import { LessonView, type RoundItem } from './lesson/LessonView.js';
import { WalkthroughView } from './lesson/WalkthroughView.js';
import {
  anotherRound,
  nextPhase,
  phaseToPractise,
  scenarioForPractice,
  type SkillRecords,
  skillRecordsFromProgress,
  withTrace,
} from './lesson/learning-path.js';
import { Notice, type NoticeMessage } from './ui/Notice.js';

type Choice = {
  readonly datasetId: string;
  readonly scenarioId: string;
  readonly scope: LessonExecutionScope;
  /** The learning-path phase, absent for a lesson on the chosen scenario. */
  readonly phaseId?: string;
  /** What the learner should know about this sky, shown on the first step. */
  readonly note?: string | null;
};
/** The phase-ring records of one learner (null owner: the development learner). */
interface RingState {
  readonly owner: string | null;
  readonly assessments: ReadonlySet<string>;
  readonly steps: ReadonlyMap<string, number>;
  readonly records: SkillRecords;
  readonly completedPhaseIds: ReadonlySet<string>;
}
const EMPTY_RINGS: RingState = {
  owner: null,
  steps: new Map(),
  assessments: new Set(),
  records: new Map(),
  completedPhaseIds: new Set(),
};

type Screen =
  | { readonly kind: 'SKY' }
  | { readonly kind: 'WALKTHROUGH'; readonly walkthrough: WalkthroughV2; readonly choice: Choice }
  | {
      readonly kind: 'LESSON';
      readonly lesson: LessonSessionV2;
      readonly choice: Choice;
      /** The result of the quick review that opened the round, once it is done. */
      readonly reviewed?: RoundItem;
    }
  | { readonly kind: 'PROGRESS' };

const problem = (caught: unknown, fallback: string): NoticeMessage => ({
  text: caught instanceof ApiError ? caught.message : fallback,
  error: true,
});

/**
 * The sky explorer is the first page (report UC-102), with the learning path beside it. A
 * phase opens with the taught walkthrough under the learner's own sky; anyone may watch it.
 * Its assessment follows on another night, with the support the learner's BKT mastery calls
 * for (report section 2.5.4), and needs an account to keep the result (UC-101). Without
 * accounts, an in-memory development learner (IMP-016) is used. Next always opens the phase
 * after this one.
 */
export function App() {
  const [user, setUser] = useState<AccountUserV1 | null>(null);
  const [accountsAvailable, setAccountsAvailable] = useState(false);
  const [developmentLearner, setDevelopmentLearner] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: 'SKY' });
  const [signingIn, setSigningIn] = useState(false);
  const [resetting, setResetting] = useState(false);
  /** Counts resets, so an open progress page loads again. */
  const [resets, setResets] = useState(0);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<NoticeMessage | null>(null);
  const [lastPhaseId, setLastPhaseId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [datasets, setDatasets] = useState<readonly DatasetSummaryV2[]>([]);
  const [comparing, setComparing] = useState(false);
  const [skyChoice, setSkyChoice] = useState<SkyChoice | null>(initialSkyChoice);
  // Each opened lesson gets a fresh walkthrough (step 1); another night keeps the step.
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
    if (!user || user.role === 'ADMIN') return undefined;
    let active = true;
    if (screen.kind === 'LESSON') return undefined;
    getProgress()
      .then((progress) => {
        if (!active) return;
        setProgressError(false);
        setRingState((previous) => ({
          owner: user.learnerId,
          steps: previous.owner === user.learnerId ? previous.steps : new Map(),
          assessments: new Set(progress.inProgressPhaseIds ?? []),
          records: skillRecordsFromProgress(progress.skills),
          completedPhaseIds: new Set(progress.completedPhaseIds ?? []),
        }));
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
    inProgressPhaseIds: new Set([...ownRings.assessments, ...ownRings.steps.keys()]),
    completedPhaseIds: ownRings.completedPhaseIds,
    note:
      user && progressError
        ? 'Your progress could not be loaded. Reload the page to try again.'
        : accountsAvailable && !user
          ? 'Sign in to keep your progress.'
          : null,
  };

  const datasetOf = (choice: { readonly datasetId: string }) =>
    datasets.find((d) => d.datasetId === choice.datasetId);
  const phasesOf = (choice: Choice) =>
    [...(datasetOf(choice)?.learningPath ?? [])].sort((a, b) => a.order - b.order);

  const chooseSky = (choice: SkyChoice) => {
    setSkyChoice(choice);
    rememberSkyChoice(choice);
  };

  /**
   * The sky a phase is taught under: the learner's city, live or on a random night. When the
   * phase's stars are too low there right now, a random night is used and the reason is said.
   */
  const skyForPhase = async (
    datasetId: string,
    scope: LessonExecutionScope,
    phase: LearningPhaseV2,
    when = skyChoice?.when ?? 'LIVE',
  ): Promise<{ scenarioId: string; note: string | null } | null> => {
    const places = datasets.find((d) => d.datasetId === datasetId)?.places ?? [];
    const place = places.find((p) => p.placeId === skyChoice?.placeId) ?? places[0];
    if (!place) {
      const scenarioId = scenarioForPractice(phase);
      return scenarioId ? { scenarioId, note: null } : null;
    }
    const ask = {
      datasetId,
      executionScope: scope,
      placeId: place.placeId,
      phaseId: phase.phaseId,
    };
    const night = await createNight({ ...ask, when });
    if (night.ready) return night;
    const random = await createNight({ ...ask, when: 'RANDOM' });
    return {
      scenarioId: random.scenarioId,
      note: `${night.note ?? ''} This lesson uses a random night instead.`.trim(),
    };
  };

  const startLesson = async (choice: Choice) => {
    const walkthrough = await createWalkthrough(
      choice.datasetId,
      choice.scenarioId,
      choice.scope,
      choice.phaseId,
    );
    setLastPhaseId(choice.phaseId ?? null);
    setOpened((n) => n + 1);
    setMessage(null);
    setScreen({ kind: 'WALKTHROUGH', walkthrough, choice });
  };

  const startPhase = async (ask: {
    readonly datasetId: string;
    readonly scope: LessonExecutionScope;
    readonly phase: LearningPhaseV2;
  }) => {
    setStarting(true);
    try {
      const sky = await skyForPhase(ask.datasetId, ask.scope, ask.phase);
      if (!sky) return;
      await startLesson({
        datasetId: ask.datasetId,
        scope: ask.scope,
        phaseId: ask.phase.phaseId,
        scenarioId: sky.scenarioId,
        note: sky.note,
      });
    } catch (caught) {
      setMessage(
        problem(caught, 'The phase could not start. Check your connection and try again.'),
      );
    } finally {
      setStarting(false);
    }
  };
  const openPhase = (choice: Choice, phase: LearningPhaseV2) =>
    void startPhase({ datasetId: choice.datasetId, scope: choice.scope, phase });

  /** The assessment waiting for the learner to sign in. */
  const [pendingAssessment, setPendingAssessment] = useState<Choice | null>(null);
  const startAssessment = async (choice: Choice, learner = learnerId) => {
    if (!learner) {
      setPendingAssessment(choice);
      setSigningIn(true);
      return;
    }
    setStarting(true);
    try {
      const lesson = await createLesson(
        choice.datasetId,
        choice.scenarioId,
        choice.scope,
        learner,
        choice.phaseId,
      );
      setMessage(null);
      setScreen({ kind: 'LESSON', lesson, choice });
    } catch (caught) {
      setMessage(
        problem(caught, 'The questions could not open. Check your connection and try again.'),
      );
    } finally {
      setStarting(false);
    }
  };

  /** The phase after the choice's phase, in path order; null after the last. */
  const following = (choice: Choice) => nextPhase(phasesOf(choice), choice.phaseId ?? null);

  /** The orientation phase has no assessment: record it as done, then go on. */
  const finishOrientation = async (choice: Choice) => {
    const { phaseId } = choice;
    if (phaseId) {
      updateRings((current) => ({
        completedPhaseIds: new Set([...current.completedPhaseIds, phaseId]),
      }));
      // Not keeping this must not stop the learner from going on.
      if (learnerId)
        completePhase(phaseId, user ? null : learnerId).catch(() =>
          setMessage({ text: 'This phase could not be saved as finished.', error: true }),
        );
    }
    const next = following(choice);
    if (next) await startPhase({ datasetId: choice.datasetId, scope: choice.scope, phase: next });
    else setScreen({ kind: 'SKY' });
  };

  /** Shows the open walkthrough under another sky, keeping the step. */
  const changeSky = async (choice: Choice, scenarioId: string | null) => {
    setComparing(true);
    try {
      const phase = phasesOf(choice).find((p) => p.phaseId === choice.phaseId);
      const sky =
        scenarioId !== null
          ? { scenarioId, note: null }
          : phase && (await skyForPhase(choice.datasetId, choice.scope, phase, 'RANDOM'));
      if (!sky) return;
      const next: Choice = { ...choice, scenarioId: sky.scenarioId, note: sky.note };
      const walkthrough = await createWalkthrough(
        next.datasetId,
        next.scenarioId,
        next.scope,
        next.phaseId,
      );
      setScreen({ kind: 'WALKTHROUGH', walkthrough, choice: next });
    } catch (caught) {
      setMessage(problem(caught, 'Another night could not be shown. Try again.'));
    } finally {
      setComparing(false);
    }
  };

  const signOut = () => {
    void logout().then(() => {
      setUser(null);
      setLastPhaseId(null);
      setRingState(EMPTY_RINGS);
      setScreen({ kind: 'SKY' });
    });
  };

  const accountSlot =
    !checked || !accountsAvailable ? null : user ? (
      <AccountMenu
        user={user}
        onProgress={() => setScreen({ kind: 'PROGRESS' })}
        onReset={() => setResetting(true)}
        onSignOut={signOut}
      />
    ) : (
      <button
        type="button"
        className="quiet-button sign-in-button"
        onClick={() => setSigningIn(true)}
      >
        Sign in
      </button>
    );

  const learning = screen.kind === 'WALKTHROUGH' || screen.kind === 'LESSON' ? screen : null;
  const learningPhases = learning ? phasesOf(learning.choice) : [];
  const learningPhase = learningPhases.find((p) => p.phaseId === learning?.choice.phaseId) ?? null;
  const learningLabels = (learning && datasetOf(learning.choice)?.skillLabels) || {};
  /** The question on an earlier skill that opens the round, until it is answered. */
  const quickReview =
    screen.kind === 'LESSON' && !screen.reviewed ? (screen.lesson.review ?? null) : null;
  const technical = learning?.choice.scope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  const next = learning ? following(learning.choice) : null;
  const lessonFrame =
    learning && learningPhase && !technical
      ? {
          phaseLine: `Phase ${learningPhase.order} of ${learningPhases.length}`,
          phaseTitle: learningPhase.title,
          journey: (close: () => void) => (
            <PhaseList
              phases={learningPhases}
              currentPhaseId={learningPhase.phaseId}
              busy={starting || comparing}
              rings={{ ...rings, labels: learningLabels }}
              onStartPhase={(phase) => {
                close();
                openPhase(learning.choice, phase);
              }}
            />
          ),
        }
      : {};
  const practise =
    learning && !technical
      ? phaseToPractise(learningPhases, ownRings.records, ownRings.completedPhaseIds)
      : null;

  // An administrator manages accounts and reads the analysis; the lessons are for learners.
  if (user?.role === 'ADMIN') return <AdminPage user={user} onSignOut={signOut} />;

  return (
    <>
      <div hidden={screen.kind !== 'SKY'} className="page">
        <ExplorerPage
          learnerId={learnerId}
          onStartLesson={startLesson}
          onRequireSignIn={() => setSigningIn(true)}
          accountSlot={accountSlot}
          skyChoice={skyChoice}
          onSkyChoice={chooseSky}
          learningPath={{
            currentPhaseId: lastPhaseId,
            rings,
            busy: starting,
            onStartPhase: (choice) => void startPhase(choice),
          }}
        />
      </div>
      {screen.kind === 'WALKTHROUGH' && (
        <WalkthroughView
          key={opened}
          walkthrough={screen.walkthrough}
          initialStep={
            learningPhase && !ownRings.completedPhaseIds.has(learningPhase.phaseId)
              ? ownRings.assessments.has(learningPhase.phaseId)
                ? Math.max(0, screen.walkthrough.frames.length - 1)
                : (ownRings.steps.get(learningPhase.phaseId) ?? 0)
              : 0
          }
          onStep={(step) => {
            if (learningPhase && !technical)
              updateRings((current) => ({
                steps: new Map(current.steps).set(learningPhase.phaseId, step),
              }));
          }}
          starting={starting}
          comparing={comparing}
          onStartAssessment={() => void startAssessment(screen.choice)}
          onCompleteOrientation={() => void finishOrientation(screen.choice)}
          nextPhaseTitle={next?.title ?? null}
          note={screen.choice.note ?? null}
          onAnotherNight={
            datasetOf(screen.choice)?.places.length && screen.choice.phaseId
              ? () => void changeSky(screen.choice, null)
              : null
          }
          onCompareScenario={(scenarioId) => void changeSky(screen.choice, scenarioId)}
          onExit={() => setScreen({ kind: 'SKY' })}
          {...lessonFrame}
        />
      )}
      {screen.kind === 'LESSON' && (
        <LessonView
          key={(quickReview ?? screen.lesson).lessonId}
          lesson={quickReview ?? screen.lesson}
          onReviewDone={
            quickReview ? (item) => setScreen({ ...screen, reviewed: item }) : undefined
          }
          reviewed={screen.reviewed ?? null}
          labels={learningLabels}
          starting={starting}
          onRepeat={() => void startAssessment(screen.choice)}
          onReview={() => {
            setStarting(true);
            void startLesson(screen.choice)
              .catch((caught: unknown) =>
                setMessage(problem(caught, 'The lesson could not open. Try again.')),
              )
              .finally(() => setStarting(false));
          }}
          onExit={() => setScreen({ kind: 'SKY' })}
          moreRounds={
            learningPhase && !technical ? anotherRound(learningPhase, ownRings.records) : null
          }
          nextPhaseTitle={next?.title ?? null}
          onNextPhase={() => next && openPhase(screen.choice, next)}
          practise={
            practise && practise.phaseId !== next?.phaseId && practise !== learningPhase
              ? { title: practise.title, onStart: () => openPhase(screen.choice, practise) }
              : null
          }
          onAnswered={(result) => {
            const trace = result.trace;
            const id = screen.choice.phaseId;
            if (trace)
              updateRings((current) => ({
                records: withTrace(current.records, trace),
                assessments:
                  id && !quickReview ? new Set([...current.assessments, id]) : current.assessments,
                completedPhaseIds:
                  result.completed && id && !quickReview
                    ? new Set([...current.completedPhaseIds, id])
                    : current.completedPhaseIds,
              }));
          }}
          {...lessonFrame}
        />
      )}
      {learning && technical && learning.choice.phaseId && (
        <LearningPathSidebar
          phases={learningPhases}
          currentPhaseId={learning.choice.phaseId}
          compact
          busy={starting || comparing}
          rings={{ ...rings, labels: learningLabels }}
          onStartPhase={(phase) => openPhase(learning.choice, phase)}
        />
      )}
      {screen.kind === 'PROGRESS' && (
        <ProgressPage
          key={resets}
          onBack={() => setScreen({ kind: 'SKY' })}
          onReset={() => setResetting(true)}
        />
      )}
      {resetting && (
        <ResetProgressDialog
          onClose={() => setResetting(false)}
          onReset={() => {
            setResetting(false);
            setResets((n) => n + 1);
            setRingState({ ...EMPTY_RINGS, owner: ringOwner });
            setLastPhaseId(null);
            setMessage({ text: 'Your progress was reset. You can start again from phase 1.' });
          }}
        />
      )}
      {signingIn && (
        <SignInDialog
          reason={
            pendingAssessment ? 'Sign in to answer the questions and keep your progress.' : null
          }
          onClose={() => {
            setSigningIn(false);
            setPendingAssessment(null);
          }}
          onSignedIn={(signedIn) => {
            setUser(signedIn);
            setSigningIn(false);
            if (pendingAssessment && signedIn.role === 'LEARNER')
              void startAssessment(pendingAssessment, signedIn.learnerId);
            setPendingAssessment(null);
          }}
        />
      )}
      {message && <Notice notice={message} onClose={() => setMessage(null)} />}
    </>
  );
}
