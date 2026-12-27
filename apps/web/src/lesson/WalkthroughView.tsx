import { useEffect, useMemo, useRef, useState } from 'react';

import type { SkyOverlayV2, WalkthroughV2 } from '@ufuq/contracts';

import { frameDirections } from '../explorer/sky-layers.js';
import { altAz, greatCircle, type Vec3, type ViewState } from '../sky/projection.js';
import {
  SkyCanvas,
  type SkyCanvasHandle,
  type SkyCanvasStar,
  type SkyLine,
} from '../sky/SkyCanvas.js';
import { normalizeHeading } from '../scene/mapping.js';
import { compassRingLayers } from './compass-ring.js';
import { poleAxis, type SkyTurn } from '../sky/sky-turn.js';
import { LESSON_COLOURS, overlayLayers } from './overlay-layers.js';

const DEG = Math.PI / 180;
const INITIAL_VIEW: ViewState = {
  azimuth: 0,
  altitude: 30 * DEG,
  fov: 100 * DEG,
  projection: 'STEREOGRAPHIC',
};
/** Lines start drawing once the camera has mostly arrived, then take this long. */
const DRAW_DELAY_MS = 700;
const DRAW_MS = 1400;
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
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'slow';
  } catch {
    // Storage may be unavailable (private mode): use the default.
  }
  return 'normal';
}

const isGuideOverlay = (overlay: SkyOverlayV2) =>
  overlay.kind === 'GUIDE_ARC' ||
  overlay.kind === 'GUIDE_RAY' ||
  overlay.kind === 'GUIDE_CONVERGENCE' ||
  overlay.kind === 'GUIDE_ARC_PARTIAL' ||
  overlay.kind === 'VERTICAL_TO_HORIZON' ||
  overlay.kind === 'HORIZON_ARC';

/**
 * The taught walkthrough (report storyboard figure 3-5): the camera flies from figure to
 * figure (van Wijk and Nuij flights, fly-to.ts), shows one active guide ray at a time,
 * lets learners pause/replay motion or compare another prevalidated time, and supports
 * unscored predict-and-reveal prompts in orientation.
 */
export function WalkthroughView({
  walkthrough,
  starting,
  comparing,
  onStartAssessment,
  onCompleteOrientation,
  nextPhaseTitle = null,
  onCompareScenario,
  onExit,
}: {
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
  const [index, setIndex] = useState(0);
  const [drawFrom, setDrawFrom] = useState(() => performance.now() + DRAW_DELAY_MS);
  const [heading, setHeading] = useState(INITIAL_VIEW.azimuth);
  const [paused, setPaused] = useState(false);
  /** The chosen turning speed (kept across frames and visits), and restarts of the turn. */
  const [speed, setSpeed] = useState<TurnSpeedId>(initialSpeed);
  const [restarts, setRestarts] = useState(0);
  const [predictions, setPredictions] = useState<Record<string, number>>({});
  const canvas = useRef<SkyCanvasHandle>(null);
  const frames = walkthrough.frames;
  const safeIndex = Math.min(index, Math.max(0, frames.length - 1));
  const frame = frames[safeIndex];
  const enuByHandle = useMemo(
    () => new Map(walkthrough.stars.map((star) => [star.handle, star.enu as Vec3])),
    [walkthrough.stars],
  );
  const canvasStars = useMemo<SkyCanvasStar[]>(
    () =>
      walkthrough.stars.map((star) => ({
        enu: star.enu,
        magnitude: star.visualMagnitude ?? 6.5,
        colorIndexBV: star.colorIndexBV,
      })),
    [walkthrough.stars],
  );
  const focusOf = (i: number): Vec3[] => {
    const f = frames[i];
    if (!f) return [];
    return [
      ...f.focusHandles.map((h) => enuByHandle.get(h)).filter((d): d is Vec3 => d !== undefined),
      ...f.focusEnu.map((d) => d as Vec3),
    ];
  };

  const motion = frame?.motion ?? null;
  // The globe view shows the whole star sphere from inside, without the ground.
  const globe = motion?.kind === 'GLOBE_TURNING';
  // Pausing holds the sky where it has turned to, and a new speed carries on from there; a
  // new frame or a restart starts from tonight's sky again.
  const factor = TURN_SPEEDS.find((option) => option.id === speed)?.factor ?? 1;
  const turn = useMemo<SkyTurn | null>(
    () =>
      motion
        ? {
            axis: poleAxis(walkthrough.observerLatitudeDegrees),
            radiansPerSecond: paused ? 0 : motion.radiansPerSecond * factor,
            startKey: `${walkthrough.walkthroughId}:${frame?.frameId ?? ''}:${restarts}`,
          }
        : null,
    [
      motion,
      paused,
      factor,
      walkthrough.observerLatitudeDegrees,
      walkthrough.walkthroughId,
      frame?.frameId,
      restarts,
    ],
  );

  /** Points the camera at a frame (the turning globe, or the frame's stars or horizon). */
  const flyToFrame = (i: number) => {
    if (frames[i]?.motion?.kind === 'GLOBE_TURNING') {
      // The pole straight ahead in an orthographic hemisphere: the turning globe.
      const pole = frames[i]?.focusEnu[0] as Vec3 | undefined;
      const { altitude, azimuth } = altAz(pole ?? [0, 1, 0]);
      canvas.current?.flyTo({ azimuth, altitude, fov: 180 * DEG, projection: 'ORTHOGRAPHIC' });
      return;
    }
    if (canvas.current?.getTarget().projection !== INITIAL_VIEW.projection)
      canvas.current?.setView(
        { projection: INITIAL_VIEW.projection, fov: INITIAL_VIEW.fov },
        false,
      );
    // Frame the named figure itself. A guide frame carries its anchor stars and pole area.
    const directions = focusOf(i);
    const target = frameDirections(directions, canvas.current?.getView().fov ?? INITIAL_VIEW.fov);
    if (!target) return;
    const { altitude, azimuth } = altAz(target.centre);
    // Directions on the horizon: look a little above it so the ground and sky both show.
    const onHorizon = frames[i]?.focusHandles.length === 0;
    const turning = frames[i]?.motion !== null && frames[i]?.motion !== undefined;
    const fov = turning
      ? Math.max(target.fov, 80 * DEG)
      : onHorizon
        ? Math.max(target.fov, 70 * DEG)
        : target.fov;
    canvas.current?.flyTo({
      azimuth,
      altitude: onHorizon ? Math.max(altitude, 14 * DEG) : altitude,
      fov,
    });
  };

  /** Opens a frame; its lines are traced once the camera has mostly arrived. */
  const goTo = (i: number) => {
    setIndex(Math.max(0, Math.min(frames.length - 1, i)));
    setPaused(false);
    setDrawFrom(performance.now() + DRAW_DELAY_MS);
  };

  // Fly to each frame when it opens or when the learner switches to a paired comparison sky.
  useEffect(() => {
    flyToFrame(safeIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, walkthrough.walkthroughId]);

  const layers = useMemo(() => {
    const lines: SkyLine[] = [];
    const labels = [];
    // Faint context: every figure line of the sky culture (unmodified CC BY-ND segments).
    for (const [a, b] of walkthrough.figureLines) {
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
    for (let i = Math.max(0, safeIndex - 1); i <= safeIndex; i += 1) {
      const current = i === safeIndex;
      const rawOverlays = frames[i]?.overlays ?? [];
      const activeOverlays = current
        ? rawOverlays
        : rawOverlays.filter(
            (overlay) => !isGuideOverlay(overlay) && overlay.kind !== 'DAILY_PATH',
          );
      const turning = frames[safeIndex]?.motion != null;
      const layer = overlayLayers(
        activeOverlays,
        (handle) => enuByHandle.get(handle),
        current ? { drawFrom, drawMs: DRAW_MS, turning } : { past: true, turning },
      );
      lines.push(
        ...layer.lines.map((line) =>
          current || line.color !== LESSON_COLOURS.figureLine
            ? line
            : { ...line, color: LESSON_COLOURS.pastLine },
        ),
      );
      labels.push(...layer.labels);
    }
    // A name already on the sky (from an earlier frame) is not drawn twice.
    const seen = new Set<string>();
    const unique = labels.filter((label) => {
      if (seen.has(label.text)) return false;
      seen.add(label.text);
      return true;
    });
    // The compass ring of the direction frames, with the Qibla marked and the facing bearing.
    const ringSpec = frames[safeIndex]?.compassRing;
    if (ringSpec) {
      const ring = compassRingLayers({
        headingAzimuth: heading,
        qiblaAzimuth: ringSpec.qiblaAzimuthRadians,
        numbered: true,
      });
      lines.unshift(...ring.lines);
      for (const label of ring.labels) if (!seen.has(label.text)) unique.push(label);
    }
    return { lines, labels: unique };
  }, [safeIndex, drawFrom, frames, walkthrough.figureLines, enuByHandle, heading]);

  const technical = walkthrough.provenance.executionScope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panel.current) {
      panel.current.scrollTop = 0;
      panel.current.querySelector<HTMLElement>('#frame-title')?.focus({ preventScroll: true });
    }
  }, [safeIndex, walkthrough.walkthroughId]);
  const last = safeIndex === frames.length - 1;
  const hasAssessment = walkthrough.hasAssessment !== false;
  const predict = frame?.predict ?? null;
  const chosenPrediction = frame
    ? predictions[`${walkthrough.walkthroughId}:${frame.frameId}`]
    : undefined;
  const hasTraceOverlay = (frame?.overlays ?? []).some(
    (o) => o.kind === 'FIGURE_LINES' || o.kind === 'PATTERN_OUTLINE' || isGuideOverlay(o),
  );

  return (
    <div className="lesson walkthrough">
      <div
        className={`sky-stage${globe ? ' globe-stage' : ''}`}
        tabIndex={0}
        aria-label="Walkthrough sky view"
      >
        <SkyCanvas
          ref={canvas}
          stars={canvasStars}
          lines={layers.lines}
          labels={layers.labels}
          initialView={INITIAL_VIEW}
          showGround={!globe}
          showCardinals={!globe}
          turn={turn}
          onViewChange={(v) => setHeading(normalizeHeading(v.azimuth))}
          ariaLabel="Walkthrough sky"
        />
      </div>

      <header className="top-bar lesson-bar">
        <span className="brand">UFUQ</span>
        <div className="lesson-title">
          <p className="eyebrow">Learn the route</p>
          <h1>{walkthrough.routeTitle}</h1>
        </div>
        <span className="chip">{walkthrough.scenario.label}</span>
        {walkthrough.compareScenario && onCompareScenario && (
          <button
            type="button"
            className="secondary"
            disabled={comparing || starting}
            title={`Switch to ${walkthrough.compareScenario.label} to see how the stars tilt at another time`}
            onClick={() => {
              setDrawFrom(performance.now() + DRAW_DELAY_MS);
              onCompareScenario(walkthrough.compareScenario!.scenarioId);
            }}
          >
            {comparing ? 'Switching sky…' : 'Compare another time'}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="secondary" onClick={onExit}>
          Back to the sky
        </button>
      </header>

      <aside className="lesson-panel" aria-live="polite">
        <div className="example-body" ref={panel}>
          {walkthrough.provenance.executionScope === 'SYNTHETIC_TECHNICAL_FIXTURE' && (
            <div className="notice" role="note">
              {walkthrough.provenance.notices[0]}
            </div>
          )}
          {frame ? (
            <section aria-labelledby="frame-title">
              <p className="eyebrow">
                Step {safeIndex + 1} of {frames.length}
              </p>
              <progress value={safeIndex + 1} max={frames.length} aria-label="Example step" />
              <h2 tabIndex={-1} id="frame-title" className="name-title">
                {frame.title.text}
                {frame.title.arabic && (
                  <span className="arabic" lang="ar">
                    {' '}
                    {frame.title.arabic}
                  </span>
                )}
              </h2>
              <p className="instruction">{frame.instruction}</p>
              <div className="walkthrough-tools">
                {motion && (
                  <button
                    type="button"
                    className="secondary turn-toggle"
                    aria-pressed={paused}
                    onClick={() => setPaused((v) => !v)}
                  >
                    {paused ? '▶ Resume' : '❚❚ Pause'}
                  </button>
                )}
                {motion && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setRestarts((n) => n + 1)}
                  >
                    Restart the sky
                  </button>
                )}
                {motion && (
                  <div className="speed-control" role="radiogroup" aria-label="Turning speed">
                    {TURN_SPEEDS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={speed === option.id}
                        className={speed === option.id ? 'selected' : ''}
                        title={`One whole turn in about ${Math.round((2 * Math.PI) / (motion.radiansPerSecond * option.factor))} seconds`}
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
                )}
                {!motion && hasTraceOverlay && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      flyToFrame(safeIndex);
                      setDrawFrom(performance.now() + DRAW_DELAY_MS);
                    }}
                  >
                    Replay trace
                  </button>
                )}
              </div>
              {motion && (
                <p className="hint">
                  Time is sped up: choose the speed, or pause and drag to look around. Outdoors,
                  daylight hides the stars for part of each turn.
                </p>
              )}
              {predict && (
                <div className="predict-box" role="group" aria-label="Unscored prediction check">
                  <p className="predict-question">{predict.question}</p>
                  <div className="predict-choices">
                    {predict.choices.map((choice, idx) => {
                      const selected = chosenPrediction === idx;
                      const revealed = chosenPrediction !== undefined;
                      const isRight = idx === predict.answerIndex;
                      return (
                        <button
                          key={choice}
                          type="button"
                          className={`secondary predict-choice${selected ? ' selected' : ''}${revealed && isRight ? ' right' : ''}`}
                          aria-pressed={selected}
                          onClick={() =>
                            setPredictions((prev) => ({
                              ...prev,
                              [`${walkthrough.walkthroughId}:${frame.frameId}`]: idx,
                            }))
                          }
                        >
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                  {chosenPrediction !== undefined && (
                    <p className="predict-reveal">
                      <strong>
                        {chosenPrediction === predict.answerIndex
                          ? 'Correct. '
                          : `Answer · ${predict.choices[predict.answerIndex]}. `}
                      </strong>
                      {predict.reveal}
                    </p>
                  )}
                </div>
              )}
              {frame.about && (
                <details key={frame.frameId} open={technical || !!frame.compassRing}>
                  <summary>About this view</summary>
                  <p className="about">{frame.about}</p>
                </details>
              )}
              {frame.layerNote && <p className="hint">{frame.layerNote}</p>}
              {frame.references.length > 0 && (
                <details className="references">
                  <summary>References ({frame.references.length})</summary>
                  <ul>
                    {frame.references.map((reference) => (
                      <li key={`${reference.title}-${reference.detail}`}>
                        {reference.title}
                        {reference.detail ? `, ${reference.detail}` : ''}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          ) : (
            <p>No figure of this route is above the horizon in this scenario.</p>
          )}
          {(!safeIndex || last) && (
            <p className="hint">
              {hasAssessment
                ? last
                  ? 'Now try it yourself. The time and your starting view can change.'
                  : 'Follow the example first. Then find your way on your own.'
                : 'Watch how the sky turns. Take your time. This part is ungraded.'}
            </p>
          )}
        </div>
        <div className="walkthrough-buttons">
          <button
            type="button"
            className="secondary"
            disabled={safeIndex === 0 || comparing || starting}
            onClick={() => goTo(safeIndex - 1)}
          >
            ← Previous
          </button>
          {!last && frames.length > 0 ? (
            <button
              type="button"
              className="primary"
              disabled={comparing || starting}
              onClick={() => goTo(safeIndex + 1)}
            >
              {technical ? 'Next →' : 'Next step →'}
            </button>
          ) : hasAssessment ? (
            <button
              type="button"
              className="primary"
              disabled={starting || comparing}
              onClick={onStartAssessment}
            >
              {starting ? 'Preparing…' : technical ? 'Start the assessment' : 'Try it myself →'}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={starting || comparing}
              onClick={onCompleteOrientation ?? onExit}
            >
              {nextPhaseTitle ? `Next phase: ${nextPhaseTitle} →` : 'Back to the sky'}
            </button>
          )}
        </div>
        {technical && !last && hasAssessment && (
          <button type="button" className="link" disabled={starting} onClick={onStartAssessment}>
            Skip to the assessment
          </button>
        )}
      </aside>
    </div>
  );
}
