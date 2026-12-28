import { Check, CircleCheck, Eye, RotateCcw } from 'lucide-react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { POINT_CIRCLE_RADIUS_SHARE } from '@ufuq/contracts';
import type {
  LessonSessionV2,
  LessonStepPromptV2,
  SkyOverlayV2,
  StepAnswerV2,
  StepFeedbackV2,
} from '@ufuq/contracts';

import { ApiError, submitAnswer } from '../api.js';
import { describeEnu, normalizeHeading } from '../scene/mapping.js';
import { altAz, directionFromAltAz, type Vec3, type ViewState } from '../sky/projection.js';
import { frameDirections } from '../explorer/sky-layers.js';
import { SkyCanvas, type SkyCanvasHandle, type SkyCanvasStar } from '../sky/SkyCanvas.js';
import { compassRingLayers, directionLineLayers } from './compass-ring.js';
import { LessonHeader, StepProgress } from './LessonHeader.js';
import type { NextRound } from './learning-path.js';
import { guideTexts, overlayLayers } from './overlay-layers.js';

const DEG = Math.PI / 180;
const STEP = 2 * DEG;
const toDegrees = (radians: number) => radians / DEG;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compassPoint = (degrees: number) => COMPASS[Math.round(degrees / 45) % 8];
/** The accessible list holds stars this bright or brighter (the route stars are all brighter). */
const LIST_MAGNITUDE_LIMIT = 3.5;
const INITIAL_VIEW: ViewState = {
  azimuth: 90 * DEG,
  altitude: 20 * DEG,
  fov: 100 * DEG,
  projection: 'STEREOGRAPHIC',
};

/** The report's three presentation levels (storyboard figures 3-5 to 3-7). */
const TECHNICAL_SUPPORT_TEXT = {
  GUIDED: 'Guided',
  FADING: 'Lines only',
  INDEPENDENT: 'From memory',
} as const;

function supportText(step: LessonStepPromptV2, technical: boolean): string {
  if (step.support.mode === 'NON_ADAPTIVE') return '';
  const state = step.support.scaffoldState;
  if (!state) return '';
  if (technical) return TECHNICAL_SUPPORT_TEXT[state];
  if (step.taskKind === 'INDICATE_DIRECTION')
    return state !== 'INDEPENDENT'
      ? step.support.cueIds.includes('FIGURE_LINES')
        ? 'With help this time: the star figures are drawn.'
        : ''
      : step.directionLines
        ? 'Without help this time: no star figures and no hint.'
        : 'Without help this time: only the stars.';
  // Say what this sky really shows, from the cues the server issued with it.
  return step.support.cueIds.includes('FIGURE_LINES')
    ? 'With help this time: the star figures are drawn, without their names.'
    : 'Without help this time: only the stars, no lines and no names.';
}

/** The stars and directions an answer's overlays show, for pointing the camera at them. */
function shownDirections(
  overlays: readonly SkyOverlayV2[],
  enuOf: (handle: string) => Vec3 | undefined,
): Vec3[] {
  // The Qibla is the end of the way: face it, not everything that led to it.
  const qibla = overlays.find((overlay) => overlay.kind === 'QIBLA_MARK');
  if (qibla)
    return [
      directionFromAltAz(0, qibla.azimuthRadians),
      directionFromAltAz(24 * DEG, qibla.azimuthRadians),
    ];
  const handles = new Set<string>();
  const directions: Vec3[] = [];
  for (const overlay of overlays) {
    if (overlay.kind === 'FIGURE_HIGHLIGHT' || overlay.kind === 'PATTERN_OUTLINE')
      overlay.memberHandles.forEach((handle) => handles.add(handle));
    else if (overlay.kind === 'VERTICAL_TO_HORIZON') {
      handles.add(overlay.fromHandle);
      const star = enuOf(overlay.fromHandle);
      if (star) directions.push(directionFromAltAz(0, altAz(star).azimuth));
    }
  }
  for (const handle of handles) {
    const star = enuOf(handle);
    if (star) directions.push(star);
  }
  return directions;
}

/** One finished question, for the list at the end of the round. */
export interface RoundItem {
  readonly name: string;
  readonly result: StepFeedbackV2['result'];
  readonly retried: boolean;
  readonly mastered: boolean;
  readonly withoutHelp: boolean;
  /** Asked as the quick review of an earlier phase. */
  readonly review: boolean;
}

export function LessonView({
  lesson,
  onExit,
  labels,
  onRepeat,
  onReview,
  starting,
  nextPhaseTitle = null,
  onNextPhase,
  practise = null,
  moreRounds = null,
  phaseLine = '',
  phaseTitle = null,
  journey = null,
  onAnswered,
  onReviewDone,
  reviewed = null,
}: {
  /** This lesson is a quick review: called with its result, to go on to the phase's questions. */
  onReviewDone?: ((item: RoundItem) => void) | undefined;
  /** The quick review that opened this round. */
  reviewed?: RoundItem | null;
  /** A phase with a skill tried but not mastered, offered beside the next phase. */
  practise?: { readonly title: string; readonly onStart: () => void } | null;
  /** Skills of this phase not mastered yet: another round comes before the next phase. */
  moreRounds?: NextRound | null;
  phaseLine?: string;
  phaseTitle?: string | null;
  journey?: ((close: () => void) => ReactNode) | null;
  lesson: LessonSessionV2;
  onExit: () => void;
  labels: Readonly<Record<string, string>>;
  onRepeat: () => void;
  onReview: () => void;
  starting: boolean;
  /** Called with every scored answer (the phase rings follow the server's trace). */
  onAnswered?: (result: StepFeedbackV2) => void;
  /** The phase after this lesson's phase, offered when the lesson is complete. */
  nextPhaseTitle?: string | null;
  onNextPhase?: () => void;
}) {
  const [openingView] = useState<ViewState>(() => ({
    ...INITIAL_VIEW,
    azimuth: Math.floor(Math.random() * 360) * DEG,
  }));
  const [view, setView] = useState<ViewState>(openingView);
  const [step, setStep] = useState(lesson.currentStep);
  const [summary, setSummary] = useState<readonly SkyOverlayV2[]>([]);
  const [feedback, setFeedback] = useState<StepFeedbackV2[]>([]);
  /** The latest result, shown as a card; a correct one waits for Next. */
  const [latest, setLatest] = useState<StepFeedbackV2 | null>(null);
  const [awaiting, setAwaiting] = useState<StepFeedbackV2 | null>(null);
  /** The answer shown as help after several misses, kept until the step is done. */
  const [help, setHelp] = useState<readonly SkyOverlayV2[]>([]);
  /** The view has left the learner's aim to show the whole answer. */
  const [showing, setShowing] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<SkyCanvasHandle>(null);

  const panel = useRef<HTMLElement>(null);
  const [round, setRound] = useState<readonly RoundItem[]>(reviewed ? [reviewed] : []);
  /** Earlier skills that a miss in this round showed to need another look. */
  const [lowered, setLowered] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    if (!panel.current) return;
    panel.current.scrollTop = 0;
    panel.current
      .querySelector<HTMLElement>(latest ? '.result-card h3' : 'h2')
      ?.focus({ preventScroll: true });
  }, [step, latest, error]);

  const allWithoutHelp =
    moreRounds?.withHelp.length === 0 && moreRounds.reviewWithHelp.length === 0;
  const names = (ids: readonly string[]) => ids.map((id) => labels[id] ?? id).join(', ');

  const directionStep = step?.taskKind === 'INDICATE_DIRECTION';
  const selectAllStep = step?.taskKind === 'SELECT_ALL_PATTERN_MEMBERS';
  // Find-it tasks: the learner drags the sky until the circle is on the answer.
  const pointStep =
    step?.taskKind === 'IDENTIFY_PATTERN_MEMBER' || step?.taskKind === 'IDENTIFY_TARGET_STAR';
  const synthetic = lesson.provenance.executionScope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  // The scene shows only what the server issued for the current step.
  // A correct answer shows the whole figure or line the learner has found, named and lit up,
  // while it is confirmed; after several misses the same is shown as help.
  const answer = useMemo(() => awaiting?.overlays ?? help, [awaiting, help]);
  const overlays = useMemo(
    () => (step ? [...step.overlays, ...answer] : summary),
    [step, answer, summary],
  );
  const indexOf = useMemo(
    () => new Map(lesson.stars.map((star, index) => [star.handle, index])),
    [lesson.stars],
  );
  const canvasStars = useMemo<SkyCanvasStar[]>(
    () =>
      lesson.stars.map((star) => ({
        enu: star.enu,
        magnitude: star.visualMagnitude ?? 6.5,
        colorIndexBV: star.colorIndexBV,
      })),
    [lesson.stars],
  );
  const ringOn = step?.compassRing ?? false;
  const directionLines = step?.directionLines ?? false;
  /** The way the learner faces, followed only while the compass ring shows it. */
  const heading = ringOn ? normalizeHeading(view.azimuth) : 0;
  const layers = useMemo(() => {
    const base = overlayLayers(overlays, (handle) => lesson.stars[indexOf.get(handle) ?? -1]?.enu);
    if (!ringOn) return base;
    // The ring shows the facing bearing; the Qibla itself is never marked in an assessment.
    const ring = compassRingLayers({
      headingAzimuth: heading,
      ...(directionLines ? { markerTop: 24 * DEG } : {}),
      qiblaAzimuth: null,
    });
    return {
      ...base,
      lines: [...ring.lines, ...(directionLines ? directionLineLayers() : []), ...base.lines],
      labels: [...base.labels, ...ring.labels],
    };
  }, [overlays, lesson.stars, indexOf, ringOn, directionLines, heading]);
  const highlighted = useMemo(
    () =>
      [
        ...selected,
        ...(focused ? [focused] : []),
        ...(awaiting?.acceptedStarHandle ? [awaiting.acceptedStarHandle] : []),
      ]
        .map((handle) => indexOf.get(handle))
        .filter((index): index is number => index !== undefined),
    [selected, focused, indexOf, awaiting],
  );
  // Turn to the answer, so the learner sees all of it and not only the star in the circle.
  useEffect(() => {
    if (answer.length === 0) return;
    const camera = canvas.current;
    if (!camera) return;
    const directions = shownDirections(answer, (handle) => {
      const star = lesson.stars[indexOf.get(handle) ?? -1];
      return star?.enu;
    });
    const target = frameDirections(directions, camera.getView().fov);
    if (!target) return;
    const { altitude, azimuth } = altAz(target.centre);
    const view = { altitude, azimuth, fov: Math.max(target.fov, 60 * DEG) };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      camera.setView(view, false);
    else camera.panTo(view);
    setShowing(true);
  }, [answer, lesson.stars, indexOf]);
  // The Qibla is asked from True North, in a view wide enough to have the lines of west and
  // east in sight on both sides: on a screen there is no arm to point with.
  useEffect(() => {
    const camera = canvas.current;
    if (!directionLines || !camera) return;
    const portrait = window.innerHeight > window.innerWidth;
    const view = { azimuth: 0, altitude: 20 * DEG, fov: (portrait ? 190 : 150) * DEG };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      camera.setView(view, false);
    else camera.panTo(view);
  }, [directionLines]);
  const visibleStars = useMemo(
    () =>
      lesson.stars
        .filter(
          (star) =>
            !star.belowGeometricHorizon && (star.visualMagnitude ?? 99) <= LIST_MAGNITUDE_LIMIT,
        )
        .map((star) => ({ star, ...describeEnu(star.enu) }))
        .sort((a, b) => (a.azimuthDegrees ?? 0) - (b.azimuthDegrees ?? 0)),
    [lesson.stars],
  );
  const labelFor = useCallback(
    (handle: string) => {
      for (const overlay of overlays) {
        if (overlay.kind === 'STAR_LABEL' && overlay.handle === handle) {
          const label = overlay.labels[0];
          return label?.transliteration ?? label?.script ?? null;
        }
        if (overlay.kind === 'PATTERN_OUTLINE' && overlay.memberHandles.includes(handle)) {
          return overlay.labels[0]?.transliteration ?? overlay.labels[0]?.script ?? null;
        }
      }
      return null;
    },
    [overlays],
  );

  const send = useCallback(
    async (answer: StepAnswerV2) => {
      if (!step || busy || awaiting) return;
      const submitted = canvas.current?.getView();
      if (submitted)
        canvas.current?.setView(
          {
            ...submitted,
            ...('azimuthRadians' in answer ? { azimuth: answer.azimuthRadians } : {}),
          },
          false,
        );
      setFocused(null);
      setBusy(true);
      setError(null);
      try {
        const result = await submitAnswer(lesson.lessonId, step.stepId, answer);
        onAnswered?.(result);
        setFeedback((previous) => [result, ...previous]);
        setLatest(result);
        const basis = result.trace?.prerequisite;
        if (basis?.masteredBefore && !basis.mastered)
          setLowered((previous) => [
            ...previous,
            labels[basis.knowledgeComponentId] ?? 'An earlier skill',
          ]);
        if (result.result === 'INCORRECT') {
          // Same step again, possibly with more support; the learner tries again.
          setStep(result.nextStep);
          if (result.revealed) setHelp(result.overlays);
        } else {
          // Correct: show the result and wait for Next.
          setRound((previous) => [
            ...previous,
            {
              name: labels[step.knowledgeComponentId ?? ''] ?? step.prompt,
              result: result.result,
              retried: result.attempt > 1,
              mastered: result.trace?.mastered ?? false,
              withoutHelp: step.support.scaffoldState === 'INDEPENDENT',
              review: onReviewDone !== undefined,
            },
          ]);
          setAwaiting(result);
          if (result.completed) setSummary(result.overlays);
        }
      } catch (caught) {
        if (
          caught instanceof ApiError &&
          caught.body?.error === 'STALE_MASTERY_REVISION' &&
          caught.body.reissuedStep
        ) {
          setLatest(null);
          setStep(caught.body.reissuedStep);
          setSelected([]);
          setError('Your progress changed in another lesson, so this task was reissued.');
        } else {
          setLatest(null);
          setError(
            'We couldn’t confirm this answer. Check your connection and try again. If the lesson has closed, reopen the example.',
          );
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, lesson.lessonId, step, onAnswered, awaiting, labels, onReviewDone],
  );

  const goNext = () => {
    if (!awaiting) return;
    const [review] = round;
    if (onReviewDone && review && awaiting.completed) {
      onReviewDone(review);
      return;
    }
    setStep(awaiting.nextStep);
    setSelected([]);
    setAwaiting(null);
    setLatest(null);
    setHelp([]);
    setShowing(false);
  };
  const cycle = (delta: number) => {
    if (visibleStars.length === 0) return;
    const index = visibleStars.findIndex((entry) => entry.star.handle === focused);
    const next = (index + delta + visibleStars.length) % visibleStars.length;
    setFocused(visibleStars[next]?.star.handle ?? null);
  };
  const selectStar = (handle: string) => {
    if (!step || !selectAllStep || busy || awaiting) return;
    setSelected((previous) =>
      previous.includes(handle) ? previous.filter((h) => h !== handle) : [...previous, handle],
    );
  };
  // The answer is where the circle (the view centre) is, at the field of view shown.
  const confirmPoint = () => {
    const aim = canvas.current?.getView() ?? view;
    void send({
      kind: 'SKY_POINT',
      azimuthRadians: normalizeHeading(aim.azimuth),
      altitudeRadians: aim.altitude,
      fovRadians: aim.fov,
    });
  };
  const submitSelection = () => {
    if (selected.length > 0) void send({ kind: 'STAR_SET_SELECTION', starHandles: selected });
  };
  // The answer is the azimuth of the view centre (the reticle).
  const confirmDirection = () =>
    void send({
      kind: 'DIRECTION',
      azimuthRadians: normalizeHeading(canvas.current?.getTarget().azimuth ?? view.azimuth),
    });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (busy || awaiting) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => canvas.current?.panBy(-STEP, 0),
      ArrowRight: () => canvas.current?.panBy(STEP, 0),
      ArrowUp: () => canvas.current?.panBy(0, STEP),
      ArrowDown: () => canvas.current?.panBy(0, -STEP),
      '+': () => canvas.current?.zoomBy(0.8),
      '=': () => canvas.current?.zoomBy(0.8),
      '-': () => canvas.current?.zoomBy(1.25),
      ']': () => cycle(1),
      '[': () => cycle(-1),
      Enter: () =>
        directionStep
          ? confirmDirection()
          : pointStep
            ? confirmPoint()
            : focused && selectStar(focused),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  };
  const focusedEntry = visibleStars.find((entry) => entry.star.handle === focused);
  const headingDegrees = toDegrees(normalizeHeading(view.azimuth));
  const traces = feedback.flatMap((entry) => (entry.trace ? [{ entry, trace: entry.trace }] : []));

  return (
    <div className="lesson">
      <div
        className={awaiting ? 'sky-stage reviewing' : 'sky-stage'}
        inert={!!step && busy}
        tabIndex={0}
        role="application"
        aria-label="Sky view. Drag to move the sky under the circle, or use the arrow keys. Scroll, or plus and minus, zoom. Enter confirms where the circle is, or your facing direction."
        onKeyDown={onKeyDown}
      >
        <SkyCanvas
          ref={canvas}
          stars={canvasStars}
          lines={layers.lines}
          labels={layers.labels}
          marks={layers.marks}
          initialView={openingView}
          showGround
          glassGround={awaiting !== null}
          showCardinals={!step?.hideCardinalLabels}
          highlighted={highlighted}
          onPick={(index) => {
            const handle = index === null ? null : lesson.stars[index]?.handle;
            if (handle) selectStar(handle);
          }}
          {...(synthetic || ringOn ? { onViewChange: setView } : {})}
          ariaLabel="Lesson sky"
        />
        {step && !selectAllStep && (synthetic || !directionStep) && !(awaiting && showing) && (
          <div
            className={awaiting?.result === 'CORRECT' ? 'reticle correct-aim' : 'reticle'}
            aria-hidden="true"
            style={
              { '--reticle-diameter': `${200 * POINT_CIRCLE_RADIUS_SHARE}cqmin` } as CSSProperties
            }
          />
        )}
        {!synthetic ? null : pointStep ? (
          <div className="heading-readout" aria-live="polite">
            Circle at azimuth {headingDegrees.toFixed(0)}° · altitude{' '}
            {toDegrees(view.altitude).toFixed(0)}°
          </div>
        ) : (
          !directionStep &&
          !step?.hideCardinalLabels && (
            <div className="heading-readout" aria-live="polite">
              Facing {headingDegrees.toFixed(0)}° ({compassPoint(headingDegrees)})
            </div>
          )
        )}
      </div>

      <LessonHeader
        title={phaseTitle ?? lesson.routeTitle}
        phaseLine={phaseLine || (synthetic ? lesson.provenance.profileId : 'Your turn')}
        skyLabel={lesson.scenario.label}
        technical={synthetic}
        journey={journey}
        onExit={onExit}
      />

      <aside className="lesson-panel" ref={panel} aria-busy={busy}>
        <div className="lesson-body">
          {synthetic && (
            <div className="notice notice-synthetic" role="note">
              {lesson.provenance.notices[0]}
            </div>
          )}
          {step ? (
            <section aria-labelledby="step-title">
              {onReviewDone ? (
                <p className="quick-review">
                  <strong>Quick review</strong> One question from an earlier phase, on another night
                </p>
              ) : (
                <StepProgress step={step.stepNumber} count={step.stepCount} />
              )}
              <h2 id="step-title" tabIndex={-1}>
                {step.prompt}
              </h2>
              {!latest && supportText(step, synthetic) && (
                <p className="hint" data-testid="support-level">
                  {supportText(step, synthetic)}
                </p>
              )}
              {!latest &&
                step.hints.map((hint) => (
                  <p key={hint} className="hint">
                    Hint: {hint}
                  </p>
                ))}
              {!latest && !selectAllStep && (
                <p className="hint">
                  {pointStep
                    ? step.taskKind === 'IDENTIFY_TARGET_STAR'
                      ? 'Drag the sky until the star sits inside the circle.'
                      : 'Drag the sky until the circle is on any part of the figure, a star or a line.'
                    : 'Drag the sky sideways until the marker on the horizon points that way.'}
                </p>
              )}
              {!latest && step.directionLines && (
                <p className="hint">
                  You start facing True North. The four lines stand at the four main directions, a
                  quarter turn apart.
                </p>
              )}
            </section>
          ) : (
            <section aria-live="polite">
              <h2 tabIndex={-1}>
                {synthetic ? 'Lesson complete' : `${phaseTitle ?? 'Phase'}: done`}
              </h2>
              <ul className="round-list">
                {round.map((item, index) => (
                  <li key={index}>
                    <span className="skill-dot">
                      <Check aria-hidden="true" />
                    </span>
                    <span>
                      {item.name}
                      <small>
                        {item.review && 'Quick review. '}
                        {item.result === 'MEASURED_NO_TOLERANCE'
                          ? 'Practised, no pass mark'
                          : item.retried
                            ? 'Correct after more than one try'
                            : item.withoutHelp
                              ? 'Correct without help'
                              : 'Correct with help'}
                      </small>
                    </span>
                    {item.mastered && <strong>Mastered</strong>}
                  </li>
                ))}
              </ul>
              {moreRounds && (
                <p>
                  {allWithoutHelp
                    ? round.every((item) => item.review || item.withoutHelp)
                      ? 'Good. To master it, find it without help once more, on another night.'
                      : 'You found it with help. To master it, find it again on another night with no lines and no help.'
                    : moreRounds.withoutHelp.length === 0 && moreRounds.reviewWithHelp.length === 0
                      ? 'Practise once more on another night, with the lines to help you.'
                      : 'Practise once more on another night. Help goes away for each skill once your first try at it is right.'}
                </p>
              )}
              {moreRounds &&
                !allWithoutHelp &&
                moreRounds.withoutHelp.length + moreRounds.reviewWithHelp.length > 0 && (
                  <ul className="next-help">
                    {moreRounds.withoutHelp.length > 0 && (
                      <li>Without help: {names(moreRounds.withoutHelp)}</li>
                    )}
                    {moreRounds.withHelp.length > 0 && (
                      <li>With help: {names(moreRounds.withHelp)}</li>
                    )}
                    {moreRounds.reviewWithHelp.length > 0 && (
                      <li>Quick review, with help: {names(moreRounds.reviewWithHelp)}</li>
                    )}
                  </ul>
                )}
              {lowered.map((name) => (
                <p key={name}>
                  {name} is no longer marked as mastered. This phase builds on it, and your first
                  try here missed.
                </p>
              ))}
              {!nextPhaseTitle && !moreRounds && !synthetic && (
                <p>
                  That was the last phase. Try it outdoors tonight, then come back for a random
                  night whenever you like.
                </p>
              )}
              {practise && !moreRounds && (
                <p className="hint">
                  {practise.title} still needs practice.{' '}
                  <button
                    type="button"
                    className="text-button"
                    disabled={starting}
                    onClick={practise.onStart}
                  >
                    Practise it now
                  </button>
                </p>
              )}
            </section>
          )}

          <section className="feedback" aria-live="polite" aria-label="Feedback">
            {busy && <p>Checking…</p>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {latest && !busy && step && (
              <div className={`result-card result-${latest.result.toLowerCase()}`}>
                <h3 tabIndex={-1}>
                  {latest.result === 'INCORRECT' ? (
                    latest.revealed ? (
                      <Eye aria-hidden="true" />
                    ) : (
                      <RotateCcw aria-hidden="true" />
                    )
                  ) : (
                    <CircleCheck aria-hidden="true" />
                  )}
                  {latest.result === 'CORRECT'
                    ? 'Correct'
                    : latest.result === 'MEASURED_NO_TOLERANCE'
                      ? 'Direction recorded'
                      : latest.revealed
                        ? 'Here it is'
                        : 'Try again'}
                </h3>
                <p>
                  {latest.result === 'MEASURED_NO_TOLERANCE'
                    ? 'There is no pass mark for this step.'
                    : latest.feedback}
                </p>
                {synthetic && awaiting && latest.acceptedStarHandle && (
                  <p className="hint">The gold ring marks the star you found.</p>
                )}
              </div>
            )}
            {step &&
              !awaiting &&
              (synthetic || !latest) &&
              guideTexts(overlays).map((guide) => (
                <p key={guide.key} className="hint">
                  {guide.text}
                </p>
              ))}
          </section>

          {step && selectAllStep && !awaiting && (
            <section className="star-list" aria-labelledby="star-list-title">
              <h3 id="star-list-title">Bright stars above the horizon</h3>
              <p className="hint">Select every star of the pattern, then submit the selection.</p>
              <ol>
                {visibleStars.map(({ star, altitudeDegrees, azimuthDegrees }, index) => {
                  const label = labelFor(star.handle);
                  const chosen = selected.includes(star.handle);
                  return (
                    <li key={star.handle}>
                      <button
                        type="button"
                        className={`${focused === star.handle ? 'focused' : ''}${chosen ? ' chosen' : ''}`}
                        disabled={busy}
                        aria-pressed={selectAllStep ? chosen : undefined}
                        onFocus={() => setFocused(star.handle)}
                        onClick={() => selectStar(star.handle)}
                        aria-label={`Star ${index + 1}${label ? `, ${label}` : ''}: magnitude ${star.visualMagnitude?.toFixed(1) ?? 'unknown'}, altitude ${altitudeDegrees.toFixed(0)} degrees, azimuth ${azimuthDegrees?.toFixed(0) ?? 'undefined'} degrees`}
                      >
                        Star {index + 1}
                        {label ? ` · ${label}` : ''} · alt {altitudeDegrees.toFixed(0)}° · az{' '}
                        {azimuthDegrees?.toFixed(0) ?? '—'}°
                      </button>
                    </li>
                  );
                })}
              </ol>
              {selectAllStep && (
                <button
                  type="button"
                  className="primary"
                  disabled={busy || selected.length === 0}
                  onClick={submitSelection}
                >
                  Submit selection ({selected.length} stars)
                </button>
              )}
              {focusedEntry && (
                <p className="hint" aria-live="polite">
                  Focused: altitude {focusedEntry.altitudeDegrees.toFixed(0)}°, azimuth{' '}
                  {focusedEntry.azimuthDegrees?.toFixed(0) ?? '—'}°
                </p>
              )}
            </section>
          )}
        </div>

        <div className="lesson-actions">
          {step && awaiting ? (
            <button type="button" className="primary" onClick={goNext}>
              {onReviewDone
                ? `Go on to ${phaseTitle ?? 'the phase'}`
                : awaiting.completed
                  ? synthetic
                    ? 'Finish'
                    : 'See how you did'
                  : 'Next'}
            </button>
          ) : step && pointStep ? (
            <button
              type="button"
              className="primary"
              disabled={busy || starting}
              onClick={confirmPoint}
            >
              {synthetic ? 'Confirm: the circle is on it' : 'It is in the circle'}
            </button>
          ) : step && directionStep ? (
            <button
              type="button"
              className="primary"
              disabled={busy || starting}
              onClick={confirmDirection}
            >
              {step.knowledgeComponentId === 'KC-05'
                ? synthetic
                  ? 'Confirm: I am facing the Qibla'
                  : 'I am facing the Qibla'
                : synthetic
                  ? 'Confirm: I am facing True North'
                  : 'I am facing True North'}
            </button>
          ) : (
            !step && (
              <>
                {moreRounds ? (
                  <button type="button" className="primary" disabled={starting} onClick={onRepeat}>
                    {starting
                      ? 'Preparing…'
                      : allWithoutHelp
                        ? 'Now without help'
                        : 'Practise again'}
                  </button>
                ) : nextPhaseTitle && onNextPhase ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={starting}
                    onClick={onNextPhase}
                  >
                    {starting ? 'Preparing…' : `Next phase: ${nextPhaseTitle}`}
                  </button>
                ) : (
                  <button type="button" className="primary" onClick={onExit}>
                    Back to the sky
                  </button>
                )}
              </>
            )
          )}
        </div>
        {!onReviewDone && (!step || error || latest?.result === 'INCORRECT') && (
          <div className="lesson-links">
            {!step &&
              (moreRounds && nextPhaseTitle && onNextPhase ? (
                <button
                  type="button"
                  className="text-button"
                  disabled={starting}
                  onClick={onNextPhase}
                >
                  Go on to {nextPhaseTitle}
                </button>
              ) : (
                !moreRounds && (
                  <button
                    type="button"
                    className="text-button"
                    disabled={starting}
                    onClick={onRepeat}
                  >
                    Practise again
                  </button>
                )
              ))}
            <button
              type="button"
              className="text-button"
              onClick={onReview}
              disabled={busy || starting}
            >
              See the lesson again
            </button>
          </div>
        )}
        {synthetic && (
          <>
            <details className="provenance">
              <summary>Data and validation details</summary>
              <ul>
                <li>Profile: {lesson.provenance.profileId}</li>
                <li>Algorithm: {lesson.provenance.algorithmId}</li>
                {synthetic && <li>Content review state: {lesson.provenance.contentReviewState}</li>}
                <li>
                  Learning configuration: {lesson.provenance.learningConfiguration.artifactId} (
                  {lesson.provenance.learningConfiguration.mode})
                </li>
                {lesson.provenance.notices.slice(synthetic ? 1 : 0).map((notice) => (
                  <li key={notice}>{notice}</li>
                ))}
              </ul>
            </details>

            <details className="provenance" data-testid="model-trace">
              <summary>Technical model trace (for developers; not learner feedback)</summary>
              <ol>
                {traces.map(({ entry, trace }) => (
                  <li key={`${entry.stepId}-${entry.attempt}`}>
                    {trace.knowledgeComponentId} · {trace.responseStatus} · {trace.attemptKind}:{' '}
                    {trace.modelDecision} ({trace.modelReasonCode}), mastery{' '}
                    {trace.masteryBefore.toFixed(4)} → {trace.masteryAfter.toFixed(4)}; scaffold{' '}
                    {trace.scaffoldDecision}
                    {trace.scaffoldFrom ? ` ${trace.scaffoldFrom} → ${trace.scaffoldTo}` : ''} (
                    {trace.scaffoldReasonCode}); threshold {trace.masteryThresholdStatus};{' '}
                    {trace.independentConfirmationStatus}
                  </li>
                ))}
              </ol>
            </details>
          </>
        )}
      </aside>
    </div>
  );
}
