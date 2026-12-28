import { ArrowLeft, Dices, Pause, Play, RotateCcw, Trees } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { SkyOverlayV2, WalkthroughV2 } from '@ufuq/contracts';

import { frameDirections } from '../explorer/sky-layers.js';
import {
  altAz,
  directionFromAltAz,
  greatCircle,
  type Vec3,
  type ViewState,
} from '../sky/projection.js';
import {
  SkyCanvas,
  type SkyCanvasHandle,
  type SkyCanvasStar,
  type SkyLine,
  type SkyMark,
} from '../sky/SkyCanvas.js';
import { compassRingLayers } from './compass-ring.js';
import { poleAxis, type SkyTurn } from '../sky/sky-turn.js';
import { viewAngle } from '../sky/steady-pan.js';
import { LessonHeader, StepProgress } from './LessonHeader.js';
import { usePhone } from '../ui/use-phone.js';
import { LESSON_COLOURS, overlayLayers } from './overlay-layers.js';

const DEG = Math.PI / 180;
const INITIAL_VIEW: ViewState = {
  azimuth: 0,
  altitude: 30 * DEG,
  fov: 100 * DEG,
  projection: 'STEREOGRAPHIC',
};
/** Lines are traced once the camera has arrived, and take this long. */
const DRAW_MS = 900;
/** How long the sky takes to fade out before another one is shown (styles.css .sky-fade). */
const FADE_MS = 160;
/** A longer turn than this is a jump for the learner: the new view fades in instead. */
const LONGEST_PAN = 100 * DEG;
/** A sky turned less than this from the next step's still looks the same. */
const SAME_MOMENT = 0.5 * DEG;
/** Turning speeds the learner can choose, as multiples of the frame's own speed. */
const TURN_SPEEDS = [
  { id: 'slow', label: 'Slow', factor: 0.5 },
  { id: 'normal', label: 'Normal', factor: 1 },
  { id: 'fast', label: 'Fast', factor: 2 },
] as const;
type TurnSpeedId = (typeof TURN_SPEEDS)[number]['id'];
const SPEED_KEY = 'ufuq.turn.speed';

/** The remembered speed; Slow for a learner who asks the system for reduced motion. */
function initialSpeed(): TurnSpeedId {
  try {
    const stored = window.localStorage.getItem(SPEED_KEY);
    if (TURN_SPEEDS.some((speed) => speed.id === stored)) return stored as TurnSpeedId;
  } catch {
    // Storage may be unavailable (private mode): use the default.
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'slow' : 'normal';
}

const isGuideOverlay = (overlay: SkyOverlayV2) =>
  overlay.kind === 'GUIDE_ARC' ||
  overlay.kind === 'GUIDE_RAY' ||
  overlay.kind === 'GUIDE_CONVERGENCE' ||
  overlay.kind === 'GUIDE_ARC_PARTIAL' ||
  overlay.kind === 'VERTICAL_TO_HORIZON' ||
  overlay.kind === 'HORIZON_ARC';

/** The widest angle between two of some directions. */
function horizonSpan(directions: readonly Vec3[]): number {
  return Math.max(
    0,
    ...directions.flatMap((a) =>
      directions.map((b) =>
        Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))),
      ),
    ),
  );
}

/** The camera's view of a step: the turning globe, or the step's stars or horizon. */
function viewOf(walkthrough: WalkthroughV2, index: number, currentFov: number): ViewState | null {
  const frame = walkthrough.frames[index];
  if (!frame) return null;
  if (frame.motion?.kind === 'GLOBE_TURNING') {
    // The pole straight ahead in an orthographic hemisphere: the turning globe.
    const pole = frame.focusEnu[0] as Vec3 | undefined;
    const { altitude, azimuth } = altAz(pole ?? [0, 1, 0]);
    return { azimuth, altitude, fov: 180 * DEG, projection: 'ORTHOGRAPHIC' };
  }
  if (frame.motion?.kind === 'FIGURE_ACROSS') {
    // Rising place, highest place and setting place all in view, facing north or south.
    const [rise, highest, set] = frame.focusEnu as readonly Vec3[];
    if (!rise || !highest || !set) return null;
    const azimuth = highest[1] < 0 ? Math.PI : 0;
    const top = altAz(highest);
    const height = Math.abs(Math.cos(top.azimuth - azimuth)) > 0.5 ? top.altitude : 90 * DEG;
    const altitude = Math.max(12 * DEG, height * 0.45);
    const centre = directionFromAltAz(altitude, azimuth);
    return {
      projection: 'STEREOGRAPHIC',
      azimuth,
      altitude,
      // The view's angle is across its shorter side, so an upright phone needs more of it.
      fov: Math.min(
        200 * DEG,
        Math.max(
          80 * DEG,
          (window.innerWidth > window.innerHeight ? 1.8 : 2.2) *
            Math.max(...[rise, highest, set].map((d) => horizonSpan([centre, d]))),
        ),
      ),
    };
  }
  const enuByHandle = new Map(walkthrough.stars.map((star) => [star.handle, star.enu as Vec3]));
  const directions = [
    ...frame.focusHandles
      .map((handle) => enuByHandle.get(handle))
      .filter((direction): direction is Vec3 => direction !== undefined),
    ...frame.focusEnu.map((direction) => direction as Vec3),
  ];
  const target = frameDirections(directions, currentFov);
  if (!target) return null;
  const { altitude, azimuth } = altAz(target.centre);
  // Directions on the horizon: look a little above it so the ground and sky both show.
  const onHorizon = directions.every((direction) => Math.abs(direction[2]) < 0.01);
  return {
    projection: INITIAL_VIEW.projection,
    azimuth,
    altitude: onHorizon ? Math.max(altitude, 14 * DEG) : altitude,
    fov: frame.motion
      ? Math.max(target.fov, 80 * DEG)
      : onHorizon
        ? // Wide enough to see from one arm to the other.
          Math.max(horizonSpan(directions) * 1.2, 70 * DEG)
        : target.fov,
  };
}

/**
 * The taught walkthrough (report storyboard figure 3-5). Between two steps under the same
 * sky the camera turns once, at an even speed (steady-pan.ts). A step that shows the sky at
 * another moment, or far behind the learner, fades in instead, so the stars are never seen
 * running backwards. One guide is shown at a time, learners can pause motion or see the
 * example on another night, and the ground is see-through, so a figure that has set stays
 * in view.
 */
export function WalkthroughView({
  initialStep = 0,
  onStep,
  walkthrough,
  starting,
  comparing,
  onStartAssessment,
  onCompleteOrientation,
  nextPhaseTitle = null,
  onCompareScenario,
  onAnotherNight = null,
  phaseLine = 'Learn the route',
  phaseTitle = null,
  note = null,
  journey = null,
  onExit,
}: {
  initialStep?: number;
  onStep?: (index: number) => void;
  /** Shows the same example under another random night. */
  onAnotherNight?: (() => void) | null;
  /** "Phase 2 of 6", and the name of the phase. */
  phaseLine?: string;
  phaseTitle?: string | null;
  /** What the learner should know about this sky, for example that it is daytime there. */
  note?: string | null;
  journey?: ((close: () => void) => ReactNode) | null;
  walkthrough: WalkthroughV2;
  starting: boolean;
  comparing?: boolean;
  onStartAssessment: () => void;
  onCompleteOrientation?: () => void;
  /** The phase after this one, offered when an orientation walkthrough ends. */
  nextPhaseTitle?: string | null;
  onCompareScenario?: (scenarioId: string) => void;
  onExit: () => void;
}) {
  const [index, setIndex] = useState(initialStep);
  const [drawFrom, setDrawFrom] = useState<number>(Infinity);
  const reduceMotion = () =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const [paused, setPaused] = useState(false);
  const waiting = useRef(0);
  const moving = drawFrom === Infinity;
  /** The chosen turning speed (kept across frames and visits), and restarts of the turn. */
  const [speed, setSpeed] = useState<TurnSpeedId>(initialSpeed);
  const [restarts, setRestarts] = useState(0);
  /** The figure has crossed the sky: the sky holds still until the learner starts it again. */
  const [ended, setEnded] = useState(false);
  const canvas = useRef<SkyCanvasHandle>(null);
  const frames = walkthrough.frames;
  const safeIndex = Math.min(index, Math.max(0, frames.length - 1));
  const frame = frames[safeIndex];
  /** The sky and step on screen: behind the text for a moment while the sky fades. */
  const [shown, setShown] = useState({ walkthrough, index: safeIndex });
  const [fading, setFading] = useState(false);
  const sky = shown.walkthrough;
  const skyFrames = sky.frames;
  const skyIndex = Math.min(shown.index, Math.max(0, skyFrames.length - 1));
  const skyFrame = skyFrames[skyIndex];
  const enuByHandle = useMemo(
    () => new Map(sky.stars.map((star) => [star.handle, star.enu as Vec3])),
    [sky.stars],
  );
  const canvasStars = useMemo<SkyCanvasStar[]>(
    () =>
      sky.stars.map((star) => ({
        enu: star.enu,
        magnitude: star.visualMagnitude ?? 6.5,
        colorIndexBV: star.colorIndexBV,
      })),
    [sky.stars],
  );
  const motion = frame?.motion ?? null;
  // The globe view shows the whole star sphere from inside, without the ground.
  const skyMotion = skyFrame?.motion ?? null;
  const globe = skyMotion?.kind === 'GLOBE_TURNING';
  // Pausing holds the sky where it has turned to, and a new speed carries on from there; a
  // new frame or a restart starts from tonight's sky again.
  const factor = TURN_SPEEDS.find((option) => option.id === speed)?.factor ?? 1;
  // A still frame may show the sky at another moment of the night: it is shown at that moment and held.
  const startTurn = skyFrame?.startTurnRadians ?? 0;
  const turn = useMemo<SkyTurn>(
    () => ({
      axis: poleAxis(sky.observerLatitudeDegrees),
      radiansPerSecond: !skyMotion || paused || moving ? 0 : skyMotion.radiansPerSecond * factor,
      startKey: `${sky.walkthroughId}:${skyFrame?.frameId ?? ''}:${restarts}`,
      startRadians: startTurn,
      ...(skyMotion?.endTurnRadians === undefined ? {} : { endRadians: skyMotion.endTurnRadians }),
    }),
    [
      skyMotion,
      paused,
      moving,
      factor,
      startTurn,
      sky.observerLatitudeDegrees,
      sky.walkthroughId,
      skyFrame?.frameId,
      restarts,
    ],
  );

  /** Opens a step. */
  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(frames.length - 1, i));
    setIndex(next);
    onStep?.(next);
  };

  // Shows the sky of each step when it opens, and when another night is chosen.
  const opened = useRef(false);
  useLayoutEffect(() => {
    const camera = canvas.current;
    if (!camera) return undefined;
    setPaused(false);
    setEnded(false);
    const target = viewOf(walkthrough, safeIndex, camera.getView().fov);
    const next = walkthrough.frames[safeIndex];
    const show = () => {
      setShown({ walkthrough, index: safeIndex });
      if (target) camera.setView(target, false);
      setFading(false);
      setDrawFrom(reduceMotion() ? 0 : performance.now());
    };
    const first = !opened.current;
    opened.current = true;
    if (first || reduceMotion()) {
      show();
      return undefined;
    }
    const from = camera.getView();
    const moved = (next?.startTurnRadians ?? 0) - camera.getTurn();
    const sameSky =
      shown.walkthrough === walkthrough &&
      Math.abs(Math.atan2(Math.sin(moved), Math.cos(moved))) < SAME_MOMENT;
    setDrawFrom(Infinity);
    if (
      sameSky &&
      (!target || (from.projection === target.projection && viewAngle(from, target) < LONGEST_PAN))
    ) {
      setFading(false);
      setShown({ walkthrough, index: safeIndex });
      if (target) camera.panTo(target);
      const settle = () => {
        if (camera.isPanning()) waiting.current = requestAnimationFrame(settle);
        else setDrawFrom(performance.now());
      };
      waiting.current = requestAnimationFrame(settle);
      return () => cancelAnimationFrame(waiting.current);
    }
    setFading(true);
    const timer = window.setTimeout(show, FADE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, walkthrough]);

  const layers = useMemo(() => {
    const lines: SkyLine[] = [];
    const labels = [];
    const marks: SkyMark[] = [];
    // Faint context: every figure line of the sky culture (unmodified CC BY-ND segments).
    for (const [a, b] of sky.figureLines) {
      const from = enuByHandle.get(a);
      const to = enuByHandle.get(b);
      if (from && to)
        lines.push({
          points: greatCircle(from, to),
          color: 'rgba(78, 116, 196, 0.28)',
          width: 1,
          trim: 6,
        });
    }
    // Keep only the immediately preceding figure outline dim; show ONE active guide at a time.
    // A sky turned to another moment starts clean: earlier names would sit in odd places.
    const turned = [skyIndex, skyIndex - 1].some((i) => skyFrames[i]?.startTurnRadians);
    for (let i = turned ? skyIndex : Math.max(0, skyIndex - 1); i <= skyIndex; i += 1) {
      const current = i === skyIndex;
      const rawOverlays = skyFrames[i]?.overlays ?? [];
      const activeOverlays = current
        ? rawOverlays
        : rawOverlays.filter(
            (overlay) => !isGuideOverlay(overlay) && overlay.kind !== 'DAILY_PATH',
          );
      const turning = skyFrames[skyIndex]?.motion != null;
      const qiblaNamed = skyFrames[skyIndex]?.compassRing?.qiblaAzimuthRadians != null;
      const layer = overlayLayers(
        activeOverlays,
        (handle) => enuByHandle.get(handle),
        current
          ? { drawFrom, drawMs: drawFrom === 0 ? 0 : DRAW_MS, turning, qiblaNamed }
          : { past: true, turning, qiblaNamed },
      );
      lines.push(
        ...layer.lines.map((line) =>
          current || line.color !== LESSON_COLOURS.figureLine
            ? line
            : { ...line, color: LESSON_COLOURS.pastLine },
        ),
      );
      labels.push(...layer.labels);
      marks.push(...layer.marks);
    }
    // A name already on the sky (from an earlier frame) is not drawn twice.
    const seen = new Set<string>();
    const unique = labels.filter((label) => {
      if (seen.has(label.text)) return false;
      seen.add(label.text);
      return true;
    });
    // The compass ring of the direction frames, with the Qibla marked and the facing bearing.
    const ringSpec = skyFrames[skyIndex]?.compassRing;
    if (ringSpec) {
      const ring = compassRingLayers({
        headingAzimuth: null,
        qiblaAzimuth: ringSpec.qiblaAzimuthRadians,
      });
      lines.unshift(...ring.lines);
      for (const label of ring.labels) if (!seen.has(label.text)) unique.push(label);
    }
    return { lines, labels: unique, marks };
  }, [skyIndex, drawFrom, skyFrames, sky.figureLines, enuByHandle]);

  const technical = walkthrough.provenance.executionScope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panel.current) {
      panel.current.scrollTop = 0;
      panel.current.querySelector<HTMLElement>('#frame-title')?.focus({ preventScroll: true });
    }
  }, [safeIndex, walkthrough.walkthroughId]);
  const last = safeIndex === frames.length - 1;
  // The sky of a phone is small: words about the night stand with the lesson, not over it.
  const phone = usePhone();
  const hasAssessment = walkthrough.hasAssessment !== false;
  return (
    <div className="lesson walkthrough">
      <div
        className={`sky-stage sky-fade${fading ? ' faded' : ''}${globe ? ' globe-stage' : ''}`}
        tabIndex={0}
        aria-label="Walkthrough sky view. Left and right arrow keys change the step."
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') goTo(safeIndex + 1);
          else if (event.key === 'ArrowLeft') goTo(safeIndex - 1);
          else return;
          event.preventDefault();
        }}
      >
        <SkyCanvas
          ref={canvas}
          stars={canvasStars}
          lines={layers.lines}
          labels={layers.labels}
          marks={layers.marks}
          initialView={INITIAL_VIEW}
          showGround={!globe}
          glassGround
          showCardinals={!globe}
          turn={turn}
          onTurnEnd={() => setEnded(true)}
          ariaLabel="Walkthrough sky"
        />
      </div>

      {note && !phone && safeIndex === 0 && (
        <p className="sky-note" role="note">
          {note}
        </p>
      )}

      <LessonHeader
        title={phaseTitle ?? walkthrough.routeTitle}
        phaseLine={phaseLine}
        skyLabel={walkthrough.scenario.label}
        technical={technical}
        journey={journey}
        onExit={onExit}
      >
        {onAnotherNight && (
          <button
            type="button"
            className="quiet-button"
            disabled={comparing || starting}
            onClick={onAnotherNight}
          >
            <Dices aria-hidden="true" />
            <span>{comparing ? 'Changing…' : 'Another night'}</span>
          </button>
        )}
        {walkthrough.compareScenario && onCompareScenario && (
          <button
            type="button"
            className="quiet-button"
            disabled={comparing || starting}
            title={`Switch to ${walkthrough.compareScenario.label} to see how the stars tilt at another time`}
            onClick={() => onCompareScenario(walkthrough.compareScenario!.scenarioId)}
          >
            {comparing ? 'Switching sky…' : 'Compare another time'}
          </button>
        )}
      </LessonHeader>

      <aside className="lesson-panel" aria-live="polite">
        <div className="lesson-body" ref={panel}>
          {technical && (
            <div className="notice" role="note">
              {walkthrough.provenance.notices[0]}
            </div>
          )}
          {frame ? (
            <section aria-labelledby="frame-title">
              <StepProgress
                step={safeIndex + 1}
                count={frames.length}
                onGoTo={(step) => goTo(step - 1)}
              />
              <h2 tabIndex={-1} id="frame-title">
                {frame.title.text}
                {frame.title.arabic && (
                  <span className="arabic" lang="ar">
                    {' '}
                    {frame.title.arabic}
                  </span>
                )}
              </h2>
              <p className="instruction">{frame.instruction}</p>
              {motion && (
                <div className="motion-controls">
                  <button
                    type="button"
                    className="icon-button"
                    disabled={ended}
                    aria-label={paused ? 'Let the sky turn' : 'Pause the sky'}
                    onClick={() => setPaused((v) => !v)}
                  >
                    {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Start the turn again"
                    onClick={() => {
                      setRestarts((n) => n + 1);
                      setPaused(false);
                      setEnded(false);
                    }}
                  >
                    <RotateCcw aria-hidden="true" />
                  </button>
                  <div className="segments" role="radiogroup" aria-label="Turning speed">
                    {TURN_SPEEDS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={speed === option.id}
                        onClick={() => {
                          setSpeed(option.id);
                          try {
                            window.localStorage.setItem(SPEED_KEY, option.id);
                          } catch {
                            // The choice still applies to this page.
                          }
                        }}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {frame.tip && (
                <p className="outdoor-tip">
                  <Trees aria-hidden="true" />
                  <span>{frame.tip}</span>
                </p>
              )}
              {note && phone && safeIndex === 0 && (
                <details className="more">
                  <summary>Shown on a random night</summary>
                  <p>{note}</p>
                </details>
              )}
              {(frame.about || frame.layerNote || frame.references.length > 0) && (
                <details key={frame.frameId} className="more" open={technical}>
                  <summary>More about this</summary>
                  {frame.about && <p>{frame.about}</p>}
                  {frame.layerNote && <p>{frame.layerNote}</p>}
                  {frame.references.length > 0 && (
                    <ul className="sources" aria-label="Sources">
                      {frame.references.map((reference) => (
                        <li key={`${reference.title}-${reference.detail}`}>
                          {reference.title}
                          {reference.detail ? `, ${reference.detail}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              )}
              {last && hasAssessment && !technical && (
                <p className="hint">
                  Now find it yourself, on a different night. The stars will sit at another angle.
                </p>
              )}
            </section>
          ) : (
            <p>None of these stars is above the horizon in this sky. Choose another night.</p>
          )}
          {hasAssessment && !last && (technical || safeIndex === 0) && (
            <button
              type="button"
              className="text-button walkthrough-skip"
              disabled={starting || comparing}
              onClick={onStartAssessment}
            >
              {technical ? 'Skip to the assessment' : 'Skip to practice'}
            </button>
          )}
        </div>
        <div className="lesson-actions">
          <button
            type="button"
            className="icon-button secondary"
            aria-label="Previous step"
            disabled={safeIndex === 0 || comparing || starting}
            onClick={() => goTo(safeIndex - 1)}
          >
            <ArrowLeft aria-hidden="true" />
          </button>
          {!last && frames.length > 0 ? (
            <button
              type="button"
              className="primary"
              disabled={comparing || starting}
              onClick={() => goTo(safeIndex + 1)}
            >
              Next
            </button>
          ) : hasAssessment ? (
            <button
              type="button"
              className="primary"
              disabled={starting || comparing}
              onClick={onStartAssessment}
            >
              {starting ? 'Preparing…' : technical ? 'Start the assessment' : 'Try it yourself'}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={starting || comparing}
              onClick={onCompleteOrientation ?? onExit}
            >
              {starting
                ? 'Preparing…'
                : nextPhaseTitle
                  ? `Next phase: ${nextPhaseTitle}`
                  : 'Back to the sky'}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
