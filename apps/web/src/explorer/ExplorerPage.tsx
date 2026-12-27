/**
 * Sky explorer, the first page (report UC-102 and storyboard): the whole naked-eye sky
 * for a scenario or a chosen instant, navigated with the mouse, touch or keyboard. A
 * lesson starts only from the top bar.
 */
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type {
  DatasetSummaryV2,
  LearningPhaseV2,
  LessonExecutionScope,
  SkyFigureV2,
  SkyReferenceV2,
  SkyViewV2,
} from '@ufuq/contracts';

import { ApiError, getSky, listDatasets } from '../api.js';
import {
  altAz,
  meanDirection,
  PROJECTIONS,
  type ProjectionId,
  type Vec3,
  type ViewState,
} from '../sky/projection.js';
import { LearningPathSidebar, type PhaseRingData } from '../lesson/LearningPathSidebar.js';
import { SkyCanvas, type SkyCanvasHandle } from '../sky/SkyCanvas.js';
import {
  FIGURE_LABEL_ID,
  type FigureDetails,
  figureDetails,
  findOptions as buildFindOptions,
  frameDirections,
  foldName,
  matchFind,
  STAR_LABEL_ID,
  type StarDetails,
  skyLayers,
  skyStars,
  starDetails,
} from './sky-layers.js';

const DEG = Math.PI / 180;
const CUSTOM = '__custom__';
const SCOPE_PREFERENCE: readonly LessonExecutionScope[] = [
  'REVIEW_PREVIEW',
  'SCIENTIFIC_PROFILE_V1',
  'SYNTHETIC_TECHNICAL_FIXTURE',
];
const SCOPE_BADGE: Record<LessonExecutionScope, string> = {
  SCIENTIFIC_PROFILE_V1: 'ScientificProfileV1',
  REVIEW_PREVIEW: '',
  SYNTHETIC_TECHNICAL_FIXTURE: 'Synthetic fixture: not the real sky',
};
const INITIAL_VIEW: ViewState = {
  azimuth: 0,
  altitude: 25 * DEG,
  fov: 110 * DEG,
  projection: 'STEREOGRAPHIC',
};

/** What an information card shows. */
type CardTarget =
  | { readonly kind: 'star'; readonly index: number }
  | { readonly kind: 'figure'; readonly figureId: string };

/** A card the reader left by following a link in it, with the view it had. */
interface CardStep {
  readonly target: CardTarget;
  readonly view: ViewState;
}

interface Selection {
  readonly datasetId: string;
  readonly scope: LessonExecutionScope;
  readonly scenarioId: string;
  readonly customUtc: string;
}

/** A 404 without a JSON body means the running API predates this web build. */
const STALE_API_MESSAGE =
  'The running API server is older than this web app (it has no sky endpoint). Stop the preview (Ctrl+C in its terminal) and start it again with npm run preview:review.';

const describeError = (caught: unknown) => {
  if (caught instanceof ApiError && caught.status === 404 && caught.body === null) {
    return STALE_API_MESSAGE;
  }
  return caught instanceof ApiError
    ? `${caught.body?.outcome ?? caught.body?.error ?? 'Error'}: ${caught.message}`
    : 'The sky could not be loaded.';
};

/** "YYYY-MM-DDTHH:mm" (datetime-local, read as UTC) to canonical whole-second UTC. */
const canonicalUtc = (value: string) => `${value}:00Z`;

/**
 * A star without an Arabic name: its IAU name, else its Hipparcos number, else its
 * magnitude. Route stars carry UFUQ ids (ufuq-star-NNN) that mean nothing to a reader.
 */
function plainStarName(sky: SkyViewV2, index: number): string {
  const modern = sky.modernNames.find((name) => name.starIndex === index);
  if (modern) return modern.name;
  const id = sky.stars.ids[index] ?? '';
  if (id.startsWith('hip-')) return id.replace('hip-', 'HIP ');
  const magnitude = sky.stars.visualMagnitudes[index];
  return magnitude === undefined ? 'Star' : `Star of magnitude ${magnitude.toFixed(1)}`;
}

export function ExplorerPage({
  learnerId,
  onStartLesson,
  accountSlot,
  onRequireSignIn,
  learningPath,
}: {
  readonly learnerId: string | null;
  /** Opens the lesson for a scenario: the walkthrough first, then the assessment. */
  readonly onStartLesson: (choice: {
    readonly datasetId: string;
    readonly scenarioId: string;
    readonly scope: LessonExecutionScope;
  }) => Promise<void>;
  /** The account menu (sign in, progress, analytics), shown before Start lesson. */
  readonly accountSlot?: ReactNode;
  /** Called when a signed-out visitor presses Start lesson (opens the sign-in dialog). */
  readonly onRequireSignIn?: () => void;
  /** The phase list beside the sky: the phase last opened, and how a phase is started. */
  readonly learningPath?: {
    readonly currentPhaseId: string | null;
    /** The learner's records for the phase rings (skill names come from the dataset). */
    readonly rings: Omit<PhaseRingData, 'labels'>;
    readonly busy: boolean;
    readonly onStartPhase: (choice: {
      readonly datasetId: string;
      readonly scope: LessonExecutionScope;
      readonly phase: LearningPhaseV2;
    }) => void;
  };
}) {
  const [datasets, setDatasets] = useState<readonly DatasetSummaryV2[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [sky, setSky] = useState<SkyViewV2 | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showLines, setShowLines] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [showGround, setShowGround] = useState(true);
  const [viewOpen, setViewOpen] = useState(false);
  const [projection, setProjection] = useState<ProjectionId>(INITIAL_VIEW.projection);
  const [view, setView] = useState<ViewState>(INITIAL_VIEW);
  const [picked, setPicked] = useState<number | null>(null);
  const [pickedFigure, setPickedFigure] = useState<string | null>(null);
  /** The cards behind the current one, for Back (cleared by any other selection). */
  const [cardHistory, setCardHistory] = useState<readonly CardStep[]>([]);
  const [searching, setSearching] = useState(false);
  const [findText, setFindText] = useState('');
  const [starting, setStarting] = useState(false);
  const canvas = useRef<SkyCanvasHandle>(null);

  const load = useCallback(async (next: Selection) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getSky(
        next.datasetId,
        next.scope,
        next.scenarioId === CUSTOM
          ? { utc: canonicalUtc(next.customUtc) }
          : { scenarioId: next.scenarioId },
      );
      setSky(result);
      setSelection(next);
      setPicked(null);
      setPickedFigure(null);
      setCardHistory([]);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  // First load: the best available dataset and scope, falling back in order.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await listDatasets();
        if (cancelled) return;
        setDatasets(response.datasets);
        const failures: string[] = [];
        for (const dataset of response.datasets) {
          for (const scope of SCOPE_PREFERENCE.filter((s) => dataset.executionScopes.includes(s))) {
            const scenario = dataset.scenarios[0];
            if (!scenario) continue;
            try {
              const result = await getSky(dataset.datasetId, scope, {
                scenarioId: scenario.scenarioId,
              });
              if (cancelled) return;
              setSky(result);
              setSelection({
                datasetId: dataset.datasetId,
                scope,
                scenarioId: scenario.scenarioId,
                customUtc: scenario.utc.slice(0, 16),
              });
              if (failures.length > 0) setNotice(`Showing ${dataset.title}. ${failures.join(' ')}`);
              return;
            } catch (caught) {
              // An outdated API cannot serve any dataset: say so once, plainly.
              if (describeError(caught) === STALE_API_MESSAGE) {
                setError(STALE_API_MESSAGE);
                return;
              }
              failures.push(
                `${dataset.title} (${scope}) is unavailable: ${describeError(caught)}.`,
              );
            }
          }
        }
        setError(failures.join(' ') || 'No dataset can be shown.');
      } catch {
        if (!cancelled) setError('The UFUQ API is not reachable.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stars = useMemo(() => (sky ? skyStars(sky) : []), [sky]);
  const layers = useMemo(
    () =>
      sky
        ? skyLayers(sky, stars, { showLines, showNames, selectedFigureId: pickedFigure })
        : { lines: [], labels: [] },
    [sky, stars, showLines, showNames, pickedFigure],
  );
  const dataset = datasets.find((d) => d.datasetId === selection?.datasetId);
  const details = sky && picked !== null ? starDetails(sky, picked) : null;
  const figureCard = sky && pickedFigure !== null ? figureDetails(sky, pickedFigure) : null;
  // A pick on the sky or a search starts a new trail of cards.
  const pickStar = useCallback((index: number | null) => {
    setPicked(index);
    setPickedFigure(null);
    setCardHistory([]);
  }, []);
  const pickFigure = useCallback((figureId: string) => {
    setPickedFigure(figureId);
    setPicked(null);
    setCardHistory([]);
  }, []);
  const show = (target: CardTarget) => {
    setPicked(target.kind === 'star' ? target.index : null);
    setPickedFigure(target.kind === 'figure' ? target.figureId : null);
  };

  /** Turns the view to the directions; below the horizon (ground shown) it says so. */
  const lookAt = (directions: readonly Vec3[], label: string, fov: number) => {
    const centre = meanDirection(directions);
    if (!centre) return;
    const { altitude, azimuth } = altAz(centre);
    const hidden = showGround && altitude < 0;
    canvas.current?.setView({ altitude: hidden ? 15 * DEG : altitude, azimuth, fov });
    setNotice(
      hidden
        ? `${label} is below the horizon now (towards azimuth ${Math.round(azimuth / DEG)}°). Turn the ground off or choose another time to see it.`
        : null,
    );
  };

  /** A link inside a card: zoom to it, select it, and remember the way back. */
  const followCardLink = (target: CardTarget) => {
    const handle = canvas.current;
    if (!sky || !handle) return;
    const current: CardTarget | null =
      picked !== null
        ? { kind: 'star', index: picked }
        : pickedFigure !== null
          ? { kind: 'figure', figureId: pickedFigure }
          : null;
    if (current) {
      // Capture before lookAt moves the controller. React may run the updater later.
      const before = handle.getTarget();
      setCardHistory((steps) => [...steps, { target: current, view: before }]);
    }
    show(target);
    const figure =
      target.kind === 'figure'
        ? sky.culture?.figures.find((f) => f.figureId === target.figureId)
        : undefined;
    const indices = target.kind === 'star' ? [target.index] : (figure?.memberIndices ?? []);
    const directions = indices.map((i) => stars[i]?.enu).filter((d) => d !== undefined);
    const frame = frameDirections(directions, handle.getTarget().fov);
    if (!frame) return;
    const name =
      target.kind === 'figure'
        ? (figure?.transliteration ?? '')
        : (sky.arabicNames.find((n) => n.starIndex === target.index)?.transliteration ??
          plainStarName(sky, target.index));
    lookAt(directions, name, frame.fov);
  };

  /** Back: the previous card, and the view it had (zooming out again). */
  const goBack = () => {
    const last = cardHistory.at(-1);
    if (!last) return;
    setCardHistory((steps) => steps.slice(0, -1));
    show(last.target);
    setNotice(null);
    canvas.current?.setView(last.view);
  };
  const onBack = cardHistory.length > 0 ? goBack : null;
  const pickLabel = useCallback(
    (id: string) => {
      if (id.startsWith(FIGURE_LABEL_ID)) pickFigure(id.slice(FIGURE_LABEL_ID.length));
      else if (id.startsWith(STAR_LABEL_ID)) pickStar(Number(id.slice(STAR_LABEL_ID.length)));
      else return false;
      return true;
    },
    [pickFigure, pickStar],
  );
  const highlighted = useMemo(() => (picked === null ? [] : [picked]), [picked]);

  const findOptions = useMemo(() => (sky ? buildFindOptions(sky) : []), [sky]);

  const matches = useMemo(() => {
    if (!searching) return [];
    const query = foldName(findText, true);
    if (!query) return findOptions;
    return findOptions.filter((option) => foldName(option.label, true).includes(query));
  }, [searching, findOptions, findText]);
  const find = (
    option = matchFind(findOptions, findText) ?? (findText.trim() ? matches[0] : undefined),
  ) => {
    if (!option || !sky) return;
    setSearching(false);
    setFindText(option.label);
    const members = option.indices.map((i) => stars[i]?.enu).filter((d) => d !== undefined);
    if (members.length === 0) return;
    lookAt(members, option.label, Math.min(view.fov, 70 * DEG));
    if (option.figureId) pickFigure(option.figureId);
    else if (option.indices.length === 1) pickStar(option.indices[0] ?? null);
  };

  const startLesson = async () => {
    if (!selection || selection.scenarioId === CUSTOM) return;
    if (!learnerId) {
      onRequireSignIn?.();
      return;
    }
    setStarting(true);
    setError(null);
    try {
      await onStartLesson({
        datasetId: selection.datasetId,
        scenarioId: selection.scenarioId,
        scope: selection.scope,
      });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setStarting(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = Math.max(view.fov / 30, 0.2 * DEG);
    const actions: Record<string, () => void> = {
      ArrowLeft: () => canvas.current?.panBy(-step, 0),
      ArrowRight: () => canvas.current?.panBy(step, 0),
      ArrowUp: () => canvas.current?.panBy(0, step),
      ArrowDown: () => canvas.current?.panBy(0, -step),
      '+': () => canvas.current?.zoomBy(0.8),
      '=': () => canvas.current?.zoomBy(0.8),
      '-': () => canvas.current?.zoomBy(1.25),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  };

  const lessonBlocked =
    selection?.scenarioId === CUSTOM
      ? 'Lessons run on reviewed scenarios: choose a scenario first.'
      : null;
  const facing = (((view.azimuth / DEG) % 360) + 360) % 360;

  const technical = selection?.scope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  const dataPicker = selection && (
    <label className="field">
      <span>Data</span>
      <select
        value={`${selection.datasetId}|${selection.scope}`}
        onChange={(event) => {
          const [datasetId, scope] = event.target.value.split('|') as [
            string,
            LessonExecutionScope,
          ];
          const next = datasets.find((d) => d.datasetId === datasetId);
          const scenario = next?.scenarios[0];
          if (!scenario) return;
          void load({
            datasetId,
            scope,
            scenarioId: scenario.scenarioId,
            customUtc: scenario.utc.slice(0, 16),
          });
        }}
      >
        {datasets.flatMap((d) =>
          d.executionScopes.map((scope) => (
            <option key={`${d.datasetId}|${scope}`} value={`${d.datasetId}|${scope}`}>
              {SCOPE_BADGE[scope] ? `${d.title} · ${SCOPE_BADGE[scope]}` : d.title}
            </option>
          )),
        )}
      </select>
    </label>
  );
  return (
    <div className={technical ? 'explorer technical' : 'explorer atlas'}>
      <div
        className="sky-stage"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label="Sky map. Drag to look around, scroll or pinch to zoom, double-click to centre. Arrow keys pan, plus and minus zoom."
      >
        {sky && (
          <SkyCanvas
            ref={canvas}
            stars={stars}
            lines={layers.lines}
            labels={layers.labels}
            initialView={INITIAL_VIEW}
            showGround={showGround}
            showCardinals
            highlighted={highlighted}
            onPick={pickStar}
            onPickLabel={pickLabel}
            onViewChange={setView}
            ariaLabel={`Night sky over ${sky.observer.label} at ${sky.utc}: ${sky.stars.count} stars.`}
          />
        )}
      </div>

      <header className="top-bar" role="banner">
        <span className="brand">UFUQ</span>
        {sky && (
          <span className="chip" title="Observer">
            {sky.observer.label}
            {selection?.scope === 'REVIEW_PREVIEW' && <small> · Preview</small>}
          </span>
        )}
        {selection && (
          <>
            {technical && dataPicker}
            <label className="field">
              <span>{technical ? 'Scenario' : 'Sky'}</span>
              <select
                value={selection.scenarioId}
                onChange={(event) => {
                  const scenarioId = event.target.value;
                  if (scenarioId === CUSTOM) setSelection({ ...selection, scenarioId });
                  else void load({ ...selection, scenarioId });
                }}
              >
                {dataset?.scenarios.map((s) => (
                  <option key={s.scenarioId} value={s.scenarioId}>
                    {s.label}
                  </option>
                ))}
                <option value={CUSTOM}>Custom date and time (UTC)…</option>
              </select>
            </label>
            {selection.scenarioId === CUSTOM && (
              <form
                className="field"
                onSubmit={(event) => {
                  event.preventDefault();
                  void load(selection);
                }}
              >
                <span>UTC</span>
                <input
                  type="datetime-local"
                  aria-label="Date and time (UTC)"
                  value={selection.customUtc}
                  min={dataset?.supportedDomain?.earliest.slice(0, 16)}
                  max={dataset?.supportedDomain?.latest.slice(0, 16)}
                  onChange={(event) =>
                    setSelection({ ...selection, customUtc: event.target.value })
                  }
                />
                <button type="submit">Show</button>
              </form>
            )}
            <form
              className="field find"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setSearching(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setSearching(false);
              }}
              onSubmit={(event) => {
                event.preventDefault();
                find();
              }}
            >
              <input
                autoComplete="off"
                onFocus={() => setSearching(true)}
                onClick={() => setSearching(true)}
                placeholder="Find a star or figure"
                aria-label="Find a star or figure"
                value={findText}
                onChange={(event) => {
                  setFindText(event.target.value);
                  setSearching(true);
                }}
              />
              {searching && (
                <div className="matches">
                  {!matches.length && (
                    <p role="status">No matches. Try another spelling or an Arabic name.</p>
                  )}
                  {matches.map((option) => (
                    <button
                      type="button"
                      key={option.label}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => find(option)}
                    >
                      <bdi>{option.label}</bdi>
                    </button>
                  ))}
                </div>
              )}
            </form>
          </>
        )}
        <span className="spacer" />
        {selection && technical && SCOPE_BADGE[selection.scope] && (
          <span className={`badge badge-${selection.scope.toLowerCase()}`}>
            {SCOPE_BADGE[selection.scope]}
          </span>
        )}
        {accountSlot}
        {(technical || !dataset?.learningPath.length) && (
          <button
            type="button"
            className="primary"
            disabled={!selection || !!lessonBlocked || starting}
            title={
              lessonBlocked ??
              (learnerId
                ? 'Start the guided lesson for this scenario'
                : 'Sign in to start a lesson')
            }
            onClick={() => void startLesson()}
          >
            {starting ? 'Preparing…' : 'Start lesson'}
          </button>
        )}
      </header>

      {learningPath && dataset && selection && (
        <LearningPathSidebar
          key={selection.scope}
          technical={technical}
          phases={dataset.learningPath}
          currentPhaseId={learningPath.currentPhaseId}
          busy={learningPath.busy || starting}
          rings={{ ...learningPath.rings, labels: dataset.skillLabels }}
          onStartPhase={(phase) =>
            learningPath.onStartPhase({
              datasetId: selection.datasetId,
              scope: selection.scope,
              phase,
            })
          }
        />
      )}

      <div className="toggle-group" role="group" aria-label="Sky layers">
        <button
          type="button"
          className="ghost"
          aria-pressed={showLines}
          onClick={() => setShowLines((v) => !v)}
        >
          <svg
            viewBox="0 0 24 24"
            width="23"
            height="23"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 17 9 6l7 7 5-9" />
            <g fill="currentColor">
              <circle cx="4" cy="17" r="2" />
              <circle cx="9" cy="6" r="2" />
              <circle cx="16" cy="13" r="2" />
              <circle cx="21" cy="4" r="2" />
            </g>
          </svg>{' '}
          Lines
        </button>
        <button
          type="button"
          className="ghost"
          aria-pressed={showNames}
          onClick={() => setShowNames((v) => !v)}
        >
          <svg
            viewBox="0 0 24 24"
            width="23"
            height="23"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 8V5h14v3M10 5v14m-4 0h8M17 12h5m-5 4h4" />
          </svg>{' '}
          Names
        </button>
        <button
          type="button"
          className="ghost"
          aria-pressed={showGround}
          onClick={() => setShowGround((v) => !v)}
        >
          <svg
            viewBox="0 0 24 24"
            width="23"
            height="23"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 17h20M5 21h14M2 14l6-7 5 6 3-3 6 5" />
            <circle cx="16" cy="5" r="2" />
          </svg>{' '}
          Ground
        </button>
      </div>

      <div
        className="view-controls"
        role="group"
        aria-label="View"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setViewOpen(false);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setViewOpen(false);
        }}
      >
        {!technical && (
          <button
            type="button"
            className="ghost view-toggle"
            aria-expanded={viewOpen}
            onClick={() => setViewOpen(!viewOpen)}
          >
            View
          </button>
        )}
        {(technical || viewOpen) && (
          <div className="projection-settings">
            <label className="field">
              <span>Projection</span>
              <select
                value={projection}
                onChange={(event) => {
                  const next = event.target.value as ProjectionId;
                  setProjection(next);
                  canvas.current?.setView({
                    projection: next,
                    fov: Math.min(view.fov, PROJECTIONS[next].maxFov),
                  });
                }}
              >
                {Object.values(PROJECTIONS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            {!technical && (
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  canvas.current?.setView(INITIAL_VIEW);
                  setProjection(INITIAL_VIEW.projection);
                  setViewOpen(false);
                }}
              >
                Reset view
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          className="ghost"
          aria-label="Zoom out"
          onClick={() => canvas.current?.zoomBy(1.25)}
        >
          −
        </button>
        <button
          type="button"
          className="ghost"
          aria-label="Zoom in"
          onClick={() => canvas.current?.zoomBy(0.8)}
        >
          +
        </button>
        <span className="readout" aria-live="off">
          Az {facing.toFixed(0)}° · Alt {(view.altitude / DEG).toFixed(0)}° · FOV{' '}
          {(view.fov / DEG).toFixed(0)}°
        </span>
      </div>

      {details && sky && (
        <StarCard
          details={details}
          onClose={() => pickStar(null)}
          onBack={onBack}
          onFigure={(figureId) => followCardLink({ kind: 'figure', figureId })}
        />
      )}
      {figureCard && (
        <FigureCard
          details={figureCard}
          sky={sky}
          onClose={() => {
            setPickedFigure(null);
            setCardHistory([]);
          }}
          onBack={onBack}
          onFigure={(figureId) => followCardLink({ kind: 'figure', figureId })}
          onStar={(index) => followCardLink({ kind: 'star', index })}
        />
      )}

      <footer className="sky-notice" role="note">
        {loading && <span className="loading">Computing the sky…</span>}
        {error && (
          <span className="error" role="alert">
            {error}
          </span>
        )}
        {notice && !error && <span>{notice}</span>}
        {sky && (
          <details>
            <summary>
              {technical ? sky.utc : 'Sky details'} · {sky.stars.count} stars
            </summary>
            {!technical && dataPicker}
            <ul>
              {sky.provenance.notices.map((n) => (
                <li key={n}>{n}</li>
              ))}
              <li>
                Positions: geometric (no refraction or atmospheric dimming); background stars use
                the display-only policy {sky.provenance.displayPolicyId}.
              </li>
              {selection?.scope === 'SYNTHETIC_TECHNICAL_FIXTURE' &&
                sky.provenance.artifacts.map((a) => (
                  <li key={a.artifactId}>
                    {a.artifactId}: {a.approvalState}
                  </li>
                ))}
              {sky.provenance.attributions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </details>
        )}
      </footer>
    </div>
  );
}

/** The card title: the name in English letters first, the Arabic script under it. */
function NameTitle({
  arabic,
  transliteration,
}: {
  readonly arabic: string;
  readonly transliteration: string;
}) {
  return (
    <hgroup className="name-title">
      <h2>{transliteration}</h2>
      <p lang="ar" dir="rtl">
        {arabic}
      </p>
    </hgroup>
  );
}

/** A name in English letters, then its Arabic script. */
function Name({
  arabic,
  transliteration,
}: {
  readonly arabic: string;
  readonly transliteration: string | null;
}) {
  return (
    <>
      {transliteration && <span className="transliteration">{transliteration}</span>}
      {transliteration && ' '}
      <span lang="ar" dir="rtl" className="arabic">
        {arabic}
      </span>
    </>
  );
}

function AlternativeNames({
  names,
}: {
  readonly names: readonly { readonly arabic: string; readonly transliteration: string | null }[];
}) {
  if (names.length === 0) return null;
  return (
    <p className="alt-names">
      Also called{' '}
      {names.map((name, i) => (
        <span key={name.arabic}>
          {i > 0 && ' · '}
          <Name arabic={name.arabic} transliteration={name.transliteration} />
        </span>
      ))}
    </p>
  );
}

function FigureLink({
  figure,
  onFigure,
}: {
  readonly figure: SkyFigureV2;
  readonly onFigure: (figureId: string) => void;
}) {
  return (
    <button type="button" className="link" onClick={() => onFigure(figure.figureId)}>
      <Name arabic={figure.arabic} transliteration={figure.transliteration} />
    </button>
  );
}

/** The works a card draws on, listed only here and shown when the reader opens them. */
function References({ items }: { readonly items: readonly SkyReferenceV2[] }) {
  if (items.length === 0) return null;
  return (
    <section className="references" aria-label="References">
      <details>
        <summary>References ({items.length})</summary>
        <ul>
          {items.map((item) => (
            <li key={item.title}>
              {item.title}
              {item.detail && `, ${item.detail}`}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Close, and Back to the previous card when the reader came from one. */
function CardButtons({
  onClose,
  onBack,
}: {
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
}) {
  return (
    <>
      {onBack && (
        <button type="button" className="back" aria-label="Back" onClick={onBack}>
          ← Back
        </button>
      )}
      <button type="button" className="close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </>
  );
}

/** Star card: the name and what the sources tell of it, then the modern origin. */
export function StarCard({
  details,
  onClose,
  onBack,
  onFigure,
}: {
  readonly details: StarDetails;
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
  readonly onFigure: (figureId: string) => void;
}) {
  const { arabic, modern } = details;
  return (
    <aside className="info-card" aria-label="Selected star">
      <CardButtons onClose={onClose} onBack={onBack} />
      {arabic ? (
        <NameTitle arabic={arabic.arabic} transliteration={arabic.transliteration} />
      ) : (
        <h2>{modern?.name ?? (details.hip ? `HIP ${details.hip}` : details.id)}</h2>
      )}
      {arabic && (
        <section className="tradition" aria-label="Arabic tradition">
          <AlternativeNames names={arabic.alternativeNames} />
          {arabic.about && <p className="about">{arabic.about}</p>}
        </section>
      )}
      {details.figures.length > 0 && (
        <section className="figures">
          <h3>Part of</h3>
          <ul>
            {details.figures.map((figure) => (
              <li key={figure.figureId}>
                <FigureLink figure={figure} onFigure={onFigure} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {modern && (
        <section className="origin" aria-label="Modern name">
          <h3>Modern name</h3>
          <details className="etymology">
            <summary>
              <strong>{modern.name}</strong> ({modern.language} origin)
            </summary>
            <p>{modern.origin}</p>
          </details>
        </section>
      )}
      <dl>
        {details.hip && (
          <>
            <dt>Catalogue</dt>
            <dd>HIP {details.hip}</dd>
          </>
        )}
        <dt>Brightness (magnitude)</dt>
        <dd>{details.magnitude?.toFixed(2)}</dd>
      </dl>
      <References
        items={[
          ...(arabic?.references ?? []),
          ...(modern ? [{ title: 'IAU Working Group on Star Names (CC BY)', detail: null }] : []),
        ].filter((item, i, all) => all.findIndex((other) => other.title === item.title) === i)}
      />
    </aside>
  );
}

/** Figure card: names, what the sources tell of it, its larger and smaller figures, its stars. */
export function FigureCard({
  details,
  sky,
  onClose,
  onBack,
  onFigure,
  onStar,
}: {
  readonly details: FigureDetails;
  readonly sky: SkyViewV2 | null;
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
  readonly onFigure: (figureId: string) => void;
  readonly onStar: (index: number) => void;
}) {
  const { figure, parent, children, members } = details;
  return (
    <aside className="info-card" aria-label="Selected figure">
      <CardButtons onClose={onClose} onBack={onBack} />
      <NameTitle arabic={figure.arabic} transliteration={figure.transliteration} />
      <section className="tradition" aria-label="Arabic tradition">
        <AlternativeNames names={figure.alternativeNames} />
        {figure.about && <p className="about">{figure.about}</p>}
      </section>
      {(parent || children.length > 0) && (
        <section className="figures">
          {parent && (
            <>
              <h3>Part of</h3>
              <FigureLink figure={parent} onFigure={onFigure} />
            </>
          )}
          {children.length > 0 && (
            <>
              <h3>Contains</h3>
              <ul>
                {children.map((child) => (
                  <li key={child.figureId}>
                    <FigureLink figure={child} onFigure={onFigure} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <section className="figures">
        <h3>Stars ({members.length})</h3>
        <ul className="members">
          {members.map(({ index, name }) => (
            <li key={index}>
              <button type="button" className="link" onClick={() => onStar(index)}>
                {name ? (
                  <Name arabic={name.arabic} transliteration={name.transliteration} />
                ) : sky ? (
                  plainStarName(sky, index)
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <References items={figure.references} />
    </aside>
  );
}
