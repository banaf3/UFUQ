/**
 * Sky explorer, the first page (report UC-102 and storyboard): the whole naked-eye sky of a
 * city, now or on a random night, navigated with the mouse, touch or keyboard. The learning
 * path stands beside it and starts the lessons. The technical fixture has no cities; it
 * keeps plain controls for the browser tests.
 */
import { Dices, Minus, Plus, SlidersHorizontal, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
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
  NightV2,
  SkyViewV2,
} from '@ufuq/contracts';

import { ApiError, createNight, getSky, listDatasets } from '../api.js';
import { PhaseList, PhaseRail } from '../lesson/PhaseList.js';
import { journeyCount, nextUp } from '../lesson/learning-path.js';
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
import { applyTurn, poleAxis, type SkyTurn, turnMatrix } from '../sky/sky-turn.js';
import { AboutDialog } from '../ui/AboutDialog.js';
import { PopPanel, SidePanel } from '../ui/Panel.js';
import { usePhone } from '../ui/use-phone.js';
import { FigureCard, StarCard } from './cards.js';
import { plainStarName } from './star-words.js';
import { PlacePicker } from './PlacePicker.js';
import { LayerButtons } from './LayerButtons.js';
import { localTime, type SkyChoice, skyTurnSince, validSkyChoice } from './sky-choice.js';
import { StarSearch } from './StarSearch.js';
import {
  FIGURE_LABEL_ID,
  figureDetails,
  findOptions as buildFindOptions,
  frameDirections,
  foldName,
  matchFind,
  STAR_LABEL_ID,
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
  SCIENTIFIC_PROFILE_V1: 'Reviewed data only',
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

/** The dataset shown. Datasets with cities take their sky from the SkyChoice instead. */
interface Selection {
  readonly datasetId: string;
  readonly scope: LessonExecutionScope;
  readonly scenarioId: string;
  readonly customUtc: string;
}

/** How often a live sky is moved on to the present moment. */
const LIVE_STEP_MS = 20_000;

/** A 404 without a JSON body means the running API predates this web build. */
const STALE_API_MESSAGE =
  'This page needs a newer UFUQ server. Restart the server, then reload the page.';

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

const PHASES_HIDDEN_KEY = 'ufuq.phases.hidden';
function rememberedPhasesHidden(): boolean {
  try {
    return window.localStorage.getItem(PHASES_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function ExplorerPage({
  learnerId,
  onStartLesson,
  accountSlot,
  onRequireSignIn,
  learningPath,
  skyChoice,
  onSkyChoice,
}: {
  /** The city and moment chosen, kept by the app because the lessons use it too. */
  readonly skyChoice: SkyChoice | null;
  readonly onSkyChoice: (choice: SkyChoice) => void;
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
  const [pathOpen, setPathOpen] = useState(false);
  const [phasesHidden, setPhasesHidden] = useState(rememberedPhasesHidden);
  const hidePhases = (hidden: boolean) => {
    setPhasesHidden(hidden);
    try {
      window.localStorage.setItem(PHASES_HIDDEN_KEY, hidden ? '1' : '');
    } catch {
      // The choice still applies to this page.
    }
  };
  /** The phase whose circle was pressed in the collapsed path. */
  const [openPhase, setOpenPhase] = useState<string | undefined>();
  const phone = usePhone();
  /** The night behind the sky shown, for a dataset with cities. */
  const [night, setNight] = useState<NightV2 | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [projection, setProjection] = useState<ProjectionId>(INITIAL_VIEW.projection);
  /** The technical fixture's readout. Learners see no numbers, so moving redraws no page. */
  const [view, setView] = useState<ViewState>(INITIAL_VIEW);
  const [picked, setPicked] = useState<number | null>(null);
  const [pickedFigure, setPickedFigure] = useState<string | null>(null);
  /** The cards behind the current one, for Back (cleared by any other selection). */
  const [cardHistory, setCardHistory] = useState<readonly CardStep[]>([]);
  const [searching, setSearching] = useState(false);
  const [findText, setFindText] = useState('');
  const [starting, setStarting] = useState(false);
  const canvas = useRef<SkyCanvasHandle>(null);
  const firstChoice = useRef(skyChoice);
  const shownChoice = useRef<SkyChoice | null>(null);

  /** The sky of a city: this moment, or a random night. */
  const loadNight = useCallback(
    async (datasetId: string, scope: LessonExecutionScope, choice: SkyChoice) => {
      const { placeId, when } = choice;
      const chosen = await createNight({ datasetId, executionScope: scope, placeId, when });
      return { chosen, view: await getSky(datasetId, scope, { scenarioId: chosen.scenarioId }) };
    },
    [],
  );
  const showNight = useCallback(
    ({ chosen, view: result }: { chosen: NightV2; view: SkyViewV2 }) => {
      setNight(chosen);
      setNow(Date.now());
      setSky(result);
      setPicked(null);
      setPickedFigure(null);
      setCardHistory([]);
      setNotice(null);
    },
    [],
  );

  const load = useCallback(async (next: Selection) => {
    setLoading(true);
    setError(null);
    try {
      setNight(null);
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
            const choice = validSkyChoice(firstChoice.current, dataset.places);
            try {
              if (choice) {
                const loaded = await loadNight(dataset.datasetId, scope, choice);
                if (cancelled) return;
                shownChoice.current = choice;
                onSkyChoice(choice);
                showNight(loaded);
                setSelection({
                  datasetId: dataset.datasetId,
                  scope,
                  scenarioId: scenario.scenarioId,
                  customUtc: '',
                });
                return;
              }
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
    // The first load runs once; later choices are loaded below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dataset = datasets.find((d) => d.datasetId === selection?.datasetId);
  const places = dataset?.places ?? [];
  const place = places.find((p) => p.placeId === skyChoice?.placeId);
  // Another city, or live or random chosen: load that sky.
  useEffect(() => {
    if (!selection || !skyChoice || !place || shownChoice.current === skyChoice) return undefined;
    let cancelled = false;
    shownChoice.current = skyChoice;
    setLoading(true);
    setError(null);
    loadNight(selection.datasetId, selection.scope, skyChoice)
      .then((loaded) => {
        if (!cancelled) showNight(loaded);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(describeError(caught));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selection, skyChoice, place, loadNight, showNight]);

  // A live sky follows the clock: it is turned a little every few seconds, which is exact
  // for stars and needs no new calculation.
  const live = night?.when === 'LIVE';
  useEffect(() => {
    if (!live) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), LIVE_STEP_MS);
    return () => window.clearInterval(timer);
  }, [live]);
  const liveTurn = live && night ? skyTurnSince(night.utc, now) : 0;
  const latitude = place?.latitudeDegrees;
  const turn = useMemo<SkyTurn | null>(
    () =>
      latitude === undefined || !night
        ? null
        : {
            axis: poleAxis(latitude),
            radiansPerSecond: 0,
            startKey: `${night.scenarioId}:${liveTurn}`,
            startRadians: liveTurn,
          },
    [latitude, night, liveTurn],
  );
  /** Where a star is now in a live sky. */
  const placeNow = (enu: Vec3): Vec3 =>
    turn && liveTurn ? applyTurn(turnMatrix(turn.axis, liveTurn), enu) : enu;

  const stars = useMemo(() => (sky ? skyStars(sky) : []), [sky]);
  const layers = useMemo(
    () =>
      sky
        ? skyLayers(sky, stars, { showLines, showNames, selectedFigureId: pickedFigure })
        : { lines: [], labels: [] },
    [sky, stars, showLines, showNames, pickedFigure],
  );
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
    const centre = meanDirection(directions.map(placeNow));
    if (!centre) return;
    const { altitude, azimuth } = altAz(centre);
    const hidden = showGround && altitude < 0;
    canvas.current?.setView({ altitude: hidden ? 15 * DEG : altitude, azimuth, fov });
    setNotice(
      hidden
        ? `${label} is below the horizon at this moment. Hide the ground to see it, or try a random night.`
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
    lookAt(
      members,
      option.label,
      Math.min((canvas.current?.getView() ?? INITIAL_VIEW).fov, 70 * DEG),
    );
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
    const step = Math.max((canvas.current?.getView() ?? INITIAL_VIEW).fov / 30, 0.2 * DEG);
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
  const shownTime =
    night && place
      ? live
        ? localTime(new Date(now), place.timeZone)
        : localTime(new Date(night.utc), place.timeZone)
      : null;
  const upNext = learningPath
    ? nextUp(dataset?.learningPath ?? [], learningPath.rings.completedPhaseIds)
    : null;
  const startPhase = (phase: LearningPhaseV2) => {
    if (!selection) return;
    setPathOpen(false);
    learningPath?.onStartPhase({
      datasetId: selection.datasetId,
      scope: selection.scope,
      phase,
    });
  };
  const phaseList = learningPath && dataset && selection && (
    <>
      <PhaseList
        phases={dataset.learningPath}
        busy={learningPath.busy}
        rings={{ ...learningPath.rings, labels: dataset.skillLabels }}
        openPhaseId={openPhase}
        onStartPhase={startPhase}
      />
      <footer className="phase-foot">
        <p>{journeyCount(dataset.learningPath, learningPath.rings.completedPhaseIds)}</p>
        {learningPath.rings.note && <p>{learningPath.rings.note}</p>}
        {sky && <AboutDialog attributions={sky.provenance.attributions} />}
      </footer>
    </>
  );
  const projectionPicker = (
    <label className="field">
      <span>{technical ? 'Projection' : 'Map shape'}</span>
      <select
        value={projection}
        onChange={(event) => {
          const next = event.target.value as ProjectionId;
          setProjection(next);
          canvas.current?.setView({
            projection: next,
            fov: Math.min(
              (canvas.current?.getView() ?? INITIAL_VIEW).fov,
              PROJECTIONS[next].maxFov,
            ),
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
  );
  const layerButtons = (
    <LayerButtons
      lines={{ on: showLines, onToggle: () => setShowLines((v) => !v) }}
      names={{ on: showNames, onToggle: () => setShowNames((v) => !v) }}
      ground={{ on: showGround, onToggle: () => setShowGround((v) => !v) }}
    />
  );
  const beside = !technical && !phone && !!phaseList;
  const layout = !beside ? '' : phasesHidden ? ' with-rail' : ' with-phases';

  return (
    <div className={`explorer${technical ? ' technical' : ''}${layout}`}>
      {beside && (
        <nav
          className={phasesHidden ? 'phase-column rail' : 'phase-column'}
          aria-label="Learning path"
        >
          {phasesHidden ? (
            <PhaseRail
              phases={dataset.learningPath}
              rings={{ ...learningPath.rings, labels: dataset.skillLabels }}
              onOpen={(phaseId) => {
                setOpenPhase(phaseId);
                hidePhases(false);
              }}
            />
          ) : (
            <div className="phase-scroll">
              <h1 className="wordmark">UFUQ</h1>
              <p className="wordmark-line">Find north and the Qibla by the stars</p>
              {phaseList}
            </div>
          )}
          <button
            type="button"
            className="phase-collapse"
            aria-expanded={!phasesHidden}
            aria-label={phasesHidden ? 'Show the phases' : 'Hide the phases'}
            title={phasesHidden ? 'Show the phases' : 'Hide the phases'}
            onClick={() => {
              setOpenPhase(undefined);
              hidePhases(!phasesHidden);
            }}
          >
            {phasesHidden ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose aria-hidden="true" />
                Hide the phases
              </>
            )}
          </button>
        </nav>
      )}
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
            turn={turn}
            onPick={pickStar}
            onPickLabel={pickLabel}
            {...(technical ? { onViewChange: setView } : {})}
            ariaLabel={`Night sky over ${place?.name ?? sky.observer.label} at ${shownTime ?? sky.utc}.`}
          />
        )}
      </div>

      {technical || !selection || !skyChoice || !place ? (
        <header className="top-bar" role="banner">
          <span className="brand">UFUQ</span>
          {technical && selection && (
            <>
              <span className="chip" title="Observer">
                {sky?.observer.label}
              </span>
              {dataPicker}
              <label className="field">
                <span>Scenario</span>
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
              <span className="spacer" />
              <span className={`badge badge-${selection.scope.toLowerCase()}`}>
                {SCOPE_BADGE[selection.scope]}
              </span>
              {accountSlot}
              <button
                type="button"
                className="primary"
                disabled={!!lessonBlocked || starting}
                title={lessonBlocked ?? 'Start the guided lesson for this scenario'}
                onClick={() => void startLesson()}
              >
                {starting ? 'Preparing…' : 'Start lesson'}
              </button>
            </>
          )}
        </header>
      ) : (
        <header className="sky-bar" role="banner">
          <div className="sky-place">
            <PlacePicker
              places={places}
              placeId={place.placeId}
              onChoose={(placeId) => onSkyChoice({ ...skyChoice, placeId })}
            />
            <p className="sky-time" aria-live="polite">
              {loading ? 'Drawing the sky…' : shownTime}
            </p>
          </div>
          <div className="sky-when">
            <ToggleGroup.Root
              type="single"
              className="segments"
              aria-label="Which sky to show"
              value={skyChoice.when}
              onValueChange={(when) => {
                if (when === 'LIVE' || when === 'RANDOM')
                  onSkyChoice({ ...skyChoice, when, roll: skyChoice.roll + 1 });
              }}
            >
              <ToggleGroup.Item value="LIVE">Live now</ToggleGroup.Item>
              <ToggleGroup.Item value="RANDOM">Random night</ToggleGroup.Item>
            </ToggleGroup.Root>
            {skyChoice.when === 'RANDOM' && (
              <button
                type="button"
                className="icon-button"
                aria-label="Another random night"
                title="Another random night"
                disabled={loading}
                onClick={() => onSkyChoice({ ...skyChoice, roll: skyChoice.roll + 1 })}
              >
                <Dices aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="sky-tools">
            <StarSearch options={findOptions} onFind={find} />
            {accountSlot}
          </div>
        </header>
      )}

      {technical && learningPath && dataset && selection && (
        <LearningPathSidebar
          key={selection.scope}
          phases={dataset.learningPath}
          currentPhaseId={learningPath.currentPhaseId}
          busy={learningPath.busy || starting}
          rings={{ ...learningPath.rings, labels: dataset.skillLabels }}
          onStartPhase={startPhase}
        />
      )}

      {layerButtons}

      <div className="view-controls" role="group" aria-label="View">
        {technical ? (
          projectionPicker
        ) : (
          <PopPanel
            open={viewOpen}
            onOpenChange={setViewOpen}
            title="Map view"
            align="end"
            trigger={
              <button type="button" className="icon-button" aria-label="Map view">
                <SlidersHorizontal aria-hidden="true" />
              </button>
            }
          >
            <div className="view-options">
              {projectionPicker}
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  canvas.current?.setView(INITIAL_VIEW);
                  setProjection(INITIAL_VIEW.projection);
                  setViewOpen(false);
                }}
              >
                Face north again
              </button>
            </div>
          </PopPanel>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="Zoom in"
          onClick={() => canvas.current?.zoomBy(0.8)}
        >
          <Plus aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Zoom out"
          onClick={() => canvas.current?.zoomBy(1.25)}
        >
          <Minus aria-hidden="true" />
        </button>
        {technical && (
          <span className="readout" aria-live="off">
            Az {facing.toFixed(0)}° · Alt {(view.altitude / DEG).toFixed(0)}° · FOV{' '}
            {(view.fov / DEG).toFixed(0)}°
          </span>
        )}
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

      {!technical && phone && phaseList && dataset && (
        <nav className="phase-dock" aria-label="Learning path">
          <SidePanel
            open={pathOpen}
            onOpenChange={setPathOpen}
            title="Your path to the Qibla"
            trigger={
              <button type="button" className="dock-path">
                <strong>{upNext ? upNext.title : 'All phases finished'}</strong>
                <span>
                  {upNext
                    ? `Phase ${upNext.order} of ${dataset.learningPath.length}. See all phases`
                    : 'Choose one to do again'}
                </span>
              </button>
            }
          >
            {phaseList}
          </SidePanel>
          {upNext && (
            <button
              type="button"
              className="primary"
              disabled={learningPath?.busy}
              onClick={() => startPhase(upNext)}
            >
              {learningPath?.rings.inProgressPhaseIds?.has(upNext.phaseId) ? 'Continue' : 'Start'}
            </button>
          )}
        </nav>
      )}

      {(error || notice || (!technical && night?.note) || technical) && (
        <footer className="sky-notice" role="note">
          {technical && loading && <span className="loading">Computing the sky…</span>}
          {error ? (
            <span className="error" role="alert">
              {error}
            </span>
          ) : notice ? (
            <span>{notice}</span>
          ) : (
            !technical && night?.note && <span className="sky-night-status">{night.note}</span>
          )}
          {technical && sky && (
            <details>
              <summary>
                {sky.utc} · {sky.stars.count} stars
              </summary>
              <ul>
                {[...sky.provenance.notices, ...sky.provenance.attributions].map((n) => (
                  <li key={n}>{n}</li>
                ))}
                {sky.provenance.artifacts.map((a) => (
                  <li key={a.artifactId}>
                    {a.artifactId}: {a.approvalState}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </footer>
      )}
    </div>
  );
}
