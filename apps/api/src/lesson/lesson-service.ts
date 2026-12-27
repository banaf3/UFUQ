/**
 * Server-authoritative lesson flow (IMP-004, IMP-018; Phase 3): evaluates the scenario sky
 * with ScientificProfileV1 semantics, selects the first eligible route from data, issues
 * opaque star handles and per-step cue snapshots, scores raw learner evidence, and passes
 * each accepted attempt through the pure learner model (tutoring-core). Lesson presentation
 * state is in memory; learner models and attempts go through the LearnerStore port
 * (in memory for the development identity, MySQL for accounts).
 */
import { randomBytes, randomInt, randomUUID } from 'node:crypto';

import {
  type DirectionMeasurement,
  measureDirectionAnswer,
  scoredOutcomeOf,
  scorePointedLocation,
  scoreStarSetSelection,
  type StarSetScore,
} from '@ufuq/assessment-core';
import {
  type ExecutionScope,
  evaluateProfile,
  type GeometricHorizontalDirection,
  PROFILE_V1_ALGORITHM_IDENTITY,
  sphericalInitialBearing,
} from '@ufuq/astronomy-core';
import type {
  ContentReview,
  CulturalLabel,
  DirectionTarget,
  GuidanceRelationship,
  LessonContentPayload,
  LessonRoute,
  LessonRouteStep,
  ScenarioPreset,
  SkyPattern,
} from '@ufuq/catalogue-schema';
import { instructionStarIds } from '@ufuq/catalogue-schema';
import {
  LESSON_CONTRACT_VERSION,
  POINT_CIRCLE_RADIUS_SHARE,
  type LessonSessionV2,
  type LessonStepPromptV2,
  type OverlayLabelV2,
  type SessionPurposeV2,
  type SkyOverlayV2,
  type SkyStarV2,
  type StepAnswerV2,
  type StepFeedbackV2,
  type TutoringTraceV2,
  type WalkthroughFrameV2,
  type WalkthroughV2,
} from '@ufuq/contracts';
import {
  type AttemptDecisionRecord,
  configuredCues,
  type CueId,
  type IssuedTaskCues,
  type LearnerModelState,
  type LearningConfigurationPayload,
  learningModeOf,
  processAttempt,
  type ResponseStatus,
} from '@ufuq/tutoring-core';

import type { ArabicSkyPayload, LoadedArtifact, LoadedDataset } from '../data/artifacts.js';
import type { LearnerStore } from '../learners/learner-store.js';
import { artifactAccepted, references } from '../sky/sky-service.js';
import { figureHorizon } from './figure-horizon.js';

export interface DatasetRegistration {
  readonly datasetId: string;
  readonly title: string;
  readonly scopes: readonly ExecutionScope[];
  readonly dataset: LoadedDataset;
  readonly notice: string;
  readonly attributions: readonly string[];
}

export class LessonError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly outcome?: string,
    readonly reissuedStep?: LessonStepPromptV2,
  ) {
    super(message);
  }
}

interface LearningBinding {
  readonly artifactId: string;
  readonly payloadSha256: string;
  readonly approvalState: string;
  readonly configuration: LearningConfigurationPayload;
}

interface IssuedTask {
  readonly stepId: string;
  /** Epoch milliseconds when the step was issued (time taken per attempt). */
  readonly issuedAt: number;
  readonly cues: IssuedTaskCues;
  /** Null for a step that credits no knowledge component. */
  readonly expectedMasteryRevision: number | null;
  readonly prompt: LessonStepPromptV2;
}

interface Session {
  readonly lessonId: string;
  readonly learnerId: string;
  readonly purpose: SessionPurposeV2;
  readonly datasetId: string;
  readonly scope: ExecutionScope;
  readonly context: SkyContext;
  readonly learning: LearningBinding;
  readonly handles: Handles;
  stepIndex: number;
  issued: IssuedTask | null;
  readonly attempts: Map<string, number>;
}

const approvalScopeOf = (scope: ExecutionScope) =>
  scope === 'SYNTHETIC_TECHNICAL_FIXTURE' ? 'SYNTHETIC_TECHNICAL_FIXTURE' : 'SCIENTIFIC_PROFILE_V1';

/** Content review acceptance mirrors scientific approval acceptance per execution scope. */
export function contentAccepted(review: ContentReview, scope: ExecutionScope): boolean {
  if (review.scope !== approvalScopeOf(scope)) return false;
  if (review.state === 'APPROVED') return true;
  return scope === 'REVIEW_PREVIEW' && review.state === 'REVIEW_REQUIRED';
}

/** The learning configuration is accepted on the same terms as any other artifact. */
export function learningAccepted(
  loaded: LoadedArtifact<LearningConfigurationPayload>,
  scope: ExecutionScope,
): boolean {
  if (loaded.status !== 'AVAILABLE' || !loaded.value) return false;
  if (loaded.value.configurationScope !== approvalScopeOf(scope)) return false;
  if (loaded.approvalState === 'APPROVED') return true;
  return scope === 'REVIEW_PREVIEW' && loaded.approvalState === 'REVIEW_REQUIRED';
}

export interface RouteEligibility {
  readonly routeId: string;
  readonly eligible: boolean;
  readonly reasons: readonly string[];
}

/**
 * IMP-018 selection: a route is eligible only when its own record and every record it
 * uses are accepted for the scope, and every required star has a valid geometric
 * direction that is not below the geometric horizon. The lowest selectionPriority wins.
 */
export function evaluateRouteEligibility(
  content: LessonContentPayload,
  directions: ReadonlyMap<string, GeometricHorizontalDirection>,
  scope: ExecutionScope,
): RouteEligibility[] {
  const patterns = new Map(content.patterns.map((p) => [p.stableId, p]));
  const relationships = new Map(content.relationships.map((r) => [r.stableId, r]));
  const directionsById = new Map(content.directions.map((d) => [d.stableId, d]));
  return [...content.routes]
    .sort(
      (a, b) => a.selectionPriority - b.selectionPriority || a.stableId.localeCompare(b.stableId),
    )
    .map((route) => {
      const reasons: string[] = [];
      if (!contentAccepted(route.review, scope)) reasons.push(`route review ${route.review.state}`);
      for (const step of route.steps) {
        const pattern = step.patternId === null ? undefined : patterns.get(step.patternId);
        if (pattern && !contentAccepted(pattern.review, scope))
          reasons.push(`${pattern.stableId} review ${pattern.review.state}`);
        const relationship =
          step.guidanceRelationshipId === null
            ? undefined
            : relationships.get(step.guidanceRelationshipId);
        if (relationship && !contentAccepted(relationship.review, scope)) {
          reasons.push(`${relationship.stableId} review ${relationship.review.state}`);
        }
        const direction =
          step.directionId === null ? undefined : directionsById.get(step.directionId);
        if (direction && !contentAccepted(direction.review, scope))
          reasons.push(`${direction.stableId} review ${direction.review.state}`);
      }
      for (const starId of route.requiredStarIds) {
        const result = directions.get(starId);
        if (!result) reasons.push(`${starId} has no valid direction`);
        else if (result.horizonClassification === 'BELOW_GEOMETRIC_HORIZON')
          reasons.push(`${starId} below the geometric horizon`);
      }
      return { routeId: route.stableId, eligible: reasons.length === 0, reasons };
    });
}

function labelsOf(labels: readonly CulturalLabel[]): OverlayLabelV2[] {
  return labels.map((l) => ({
    languageTag: l.languageTag,
    script: l.script,
    transliteration: l.transliteration,
    gloss: l.gloss,
    layer: l.layer,
  }));
}

/** Transport rounding (about 0.2 arcsec); the server keeps full precision for scoring. */
const roundedEnu = (enu: readonly number[]): [number, number, number] => [
  Math.round((enu[0] as number) * 1e6) / 1e6,
  Math.round((enu[1] as number) * 1e6) / 1e6,
  Math.round((enu[2] as number) * 1e6) / 1e6,
];

function traceOf(
  record: AttemptDecisionRecord,
  response: ResponseStatus,
  attemptKind: string,
): TutoringTraceV2 {
  const model = record.model;
  const before =
    model.kind === 'NO_MODEL_UPDATE'
      ? { mastery: model.masteryUnchanged, revision: model.revisionUnchanged }
      : { mastery: model.priorMastery, revision: model.priorRevision };
  const after =
    model.kind === 'NO_MODEL_UPDATE'
      ? before
      : { mastery: model.nextMasteryAfterTransition, revision: model.nextRevision };
  const scaffold = record.scaffold;
  const adaptive = scaffold.kind !== 'SCAFFOLD_NOT_ADAPTIVE';
  return {
    knowledgeComponentId: record.knowledgeComponentId,
    mode: record.mode,
    responseStatus: response,
    attemptKind,
    observationDecision: record.observation.decision,
    observationReasonCode:
      'ruleId' in record.observation
        ? record.observation.instruction.reasonCode
        : record.observation.reasonCode,
    modelDecision: model.kind,
    modelReasonCode: model.reasonCode,
    masteryBefore: before.mastery,
    masteryAfter: after.mastery,
    revisionBefore: before.revision,
    revisionAfter: after.revision,
    scaffoldDecision: scaffold.kind,
    scaffoldFrom: adaptive ? scaffold.fromState : null,
    scaffoldTo: adaptive ? scaffold.toState : null,
    scaffoldReasonCode: scaffold.reasonCode,
    masteryThresholdStatus: record.masteryThreshold.status,
    independentConfirmationStatus: record.independentConfirmation.status,
  };
}

const DEG = Math.PI / 180;

/** "292° 07′" from radians, for learner-facing bearings. */
export function degreesMinutes(radians: number): string {
  const totalMinutes = Math.round((radians / DEG) * 60);
  const whole = Math.floor(totalMinutes / 60);
  return `${whole}° ${String(totalMinutes - whole * 60).padStart(2, '0')}′`;
}

function turnFromNorth(bearing: number): string {
  if (bearing === 0) return 'Keep facing north.';
  if (bearing === Math.PI) return 'Turn to face south.';
  const left = bearing > Math.PI;
  const angle = left ? 2 * Math.PI - bearing : bearing;
  return `From north, turn ${degreesMinutes(angle)} to your ${left ? 'left' : 'right'}.`;
}

const horizonEnu = (azimuth: number): [number, number, number] =>
  roundedEnu([Math.sin(azimuth), Math.cos(azimuth), 0]);

/** Everything a lesson or a walkthrough needs about one scenario's sky. */
interface SkyContext {
  readonly registration: DatasetRegistration;
  readonly content: LessonContentPayload;
  readonly scenario: ScenarioPreset;
  readonly observerLabel: string;
  readonly observerLatitudeDegrees: number;
  /** The learning-path phase the route was chosen for, or null. */
  readonly phaseId: string | null;
  readonly profileId: string;
  readonly artifactHashes: readonly string[];
  readonly directions: ReadonlyMap<string, GeometricHorizontalDirection>;
  readonly background: readonly {
    readonly starId: string;
    readonly enu: readonly number[];
    readonly visualMagnitude: number | null;
    readonly colorIndexBV: number | null;
    readonly altitudeRadians: number;
  }[];
  readonly colorOf: ReadonlyMap<string, number | null>;
  readonly hipOfRoute: ReadonlyMap<string, number>;
  readonly routeStarByHip: ReadonlyMap<number, string>;
  readonly route: LessonRoute;
  readonly soleCompleteHelper: boolean;
  /** Server-side target azimuth of every direction record (rad, clockwise from north). */
  readonly targetAzimuths: ReadonlyMap<string, number>;
  /** The Arabic sky culture when its artifact is accepted for the scope, else null. */
  readonly culture: ArabicSkyPayload | null;
}

interface Handles {
  readonly handleOf: ReadonlyMap<string, string>;
  readonly starOf: ReadonlyMap<string, string>;
}

function allocateHandles(starIds: readonly string[]): Handles {
  const handleOf = new Map<string, string>();
  const starOf = new Map<string, string>();
  for (const starId of [...starIds].sort()) {
    let handle: string;
    do handle = `h-${randomBytes(6).toString('hex')}`;
    while (starOf.has(handle));
    handleOf.set(starId, handle);
    starOf.set(handle, starId);
  }
  return { handleOf, starOf };
}

function skyStars(context: SkyContext, handles: Handles): SkyStarV2[] {
  return [
    ...[...context.directions.entries()].map(([starId, direction]) => ({
      handle: handles.handleOf.get(starId) as string,
      enu: roundedEnu(direction.enu),
      visualMagnitude: direction.visualMagnitude,
      colorIndexBV: context.colorOf.get(`hip-${context.hipOfRoute.get(starId)}`) ?? null,
      belowGeometricHorizon: direction.horizonClassification === 'BELOW_GEOMETRIC_HORIZON',
    })),
    ...context.background.map((star) => ({
      handle: handles.handleOf.get(star.starId) as string,
      enu: roundedEnu(star.enu),
      visualMagnitude: star.visualMagnitude,
      colorIndexBV: star.colorIndexBV,
      belowGeometricHorizon: star.altitudeRadians < 0,
    })),
  ].sort((a, b) => a.handle.localeCompare(b.handle)); // list position reveals nothing
}

/** Maps the culture's HIP numbers to this lesson's handles (route stars or display stars). */
function cultureHandle(context: SkyContext, handles: Handles, hip: number): string | undefined {
  return handles.handleOf.get(context.routeStarByHip.get(hip) ?? `hip-${hip}`);
}

function figureLines(
  context: SkyContext,
  handles: Handles,
  figures: ArabicSkyPayload['figures'],
): [string, string][] {
  const seen = new Set<string>();
  const segments: [string, string][] = [];
  for (const figure of figures) {
    for (const [a, b] of figure.segments) {
      const from = cultureHandle(context, handles, a);
      const to = cultureHandle(context, handles, b);
      const key = [from, to].sort().join('|');
      if (from === undefined || to === undefined || seen.has(key)) continue;
      seen.add(key);
      segments.push([from, to]);
    }
  }
  return segments;
}

function figureNames(
  context: SkyContext,
  handles: Handles,
  culture: ArabicSkyPayload,
  figures: ArabicSkyPayload['figures'],
  stars: ArabicSkyPayload['stars'],
): SkyOverlayV2 {
  return {
    kind: 'FIGURE_NAMES',
    figures: figures.flatMap((figure) => {
      const memberHandles = figure.members
        .map((hip) => cultureHandle(context, handles, hip))
        .filter((handle): handle is string => handle !== undefined);
      return memberHandles.length === 0
        ? []
        : [
            {
              memberHandles,
              arabic: figure.arabic,
              transliteration: figure.transliteration,
              child: figure.parentId !== null,
            },
          ];
    }),
    stars: stars.flatMap((star) => {
      const handle = cultureHandle(context, handles, star.hip);
      return handle === undefined
        ? []
        : [
            {
              handle,
              arabic: star.arabic,
              transliteration: star.transliteration,
              guidanceTarget: culture.guidanceTarget?.hip === star.hip,
            },
          ];
    }),
  };
}

function directionName(direction: DirectionTarget): string {
  return direction.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING'
    ? 'the Qibla'
    : 'True North';
}

export class LessonService {
  private readonly sessions = new Map<string, Session>();
  private readonly maxSessions = 500;

  constructor(
    private readonly datasets: ReadonlyMap<string, DatasetRegistration>,
    private readonly learners: LearnerStore | null,
  ) {}

  listDatasets() {
    return [...this.datasets.values()].map((registration) => {
      const d = registration.dataset;
      const approvals = [d.stars, d.leap, d.eop, d.observer, d.domain, d.content, d.learning].map(
        (artifact) => ({
          artifactId: artifact.artifactId,
          state: artifact.status === 'AVAILABLE' ? artifact.approvalState : artifact.status,
        }),
      );
      return {
        datasetId: registration.datasetId,
        title: registration.title,
        executionScopes: registration.scopes,
        approvalSummary: approvals,
        scenarios: (d.content.value?.scenarios ?? []).map((s) => ({
          scenarioId: s.scenarioId,
          label: s.label,
          utc: s.utc,
        })),
        learningMode: d.learning.value
          ? learningModeOf(d.learning.value)
          : ('UNAVAILABLE' as const),
        supportedDomain: d.domain.value
          ? {
              earliest: d.domain.value.earliest.canonicalUtc,
              earliestBoundary: d.domain.value.earliest.boundary,
              latest: d.domain.value.latest.canonicalUtc,
              latestBoundary: d.domain.value.latest.boundary,
            }
          : null,
        observerLabel: d.observer.value?.displayLabel ?? '',
        notice: registration.notice,
        learningPath: (d.content.value?.learningPath ?? []).map((phase) => ({
          phaseId: phase.phaseId,
          order: phase.order,
          title: phase.title,
          goal: phase.goal,
          ...(phase.phaseKind ? { phaseKind: phase.phaseKind } : {}),
          ...(phase.phaseKind === 'CAPSTONE' ? { capstoneTargetCount: phase.routeIds.length } : {}),
          ringSkillIds: phase.ringSkillIds,
          scenarioIds: phase.scenarioIds,
        })),
        skillLabels: Object.fromEntries(
          Object.entries(d.content.value?.skillLabels ?? {}).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        ),
      };
    });
  }

  /** Evaluates the scenario sky and selects the first eligible route (IMP-018). */
  private prepare(
    datasetId: string,
    scenarioId: string,
    scope: ExecutionScope,
    phaseId: string | null = null,
  ): SkyContext {
    const registration = this.datasets.get(datasetId);
    if (!registration)
      throw new LessonError(404, 'UNKNOWN_DATASET', `Unknown dataset ${datasetId}.`);
    if (!registration.scopes.includes(scope)) {
      throw new LessonError(
        403,
        'SCOPE_NOT_ENABLED',
        `Execution scope ${scope} is not enabled for ${datasetId}.`,
      );
    }
    const data = registration.dataset;
    const content = data.content.value;
    if (!content) {
      throw new LessonError(
        422,
        'REQUIRED_ARTIFACT_UNAVAILABLE',
        `Lesson content ${data.content.status}.`,
        'REQUIRED_ARTIFACT_UNAVAILABLE',
      );
    }
    const scenario = content.scenarios.find((s) => s.scenarioId === scenarioId);
    if (!scenario)
      throw new LessonError(404, 'UNKNOWN_SCENARIO', `Unknown scenario ${scenarioId}.`);
    if (!contentAccepted(scenario.review, scope)) {
      throw new LessonError(
        422,
        'REQUIRED_STATE_NOT_SCIENTIFICALLY_APPROVED',
        `Scenario review is ${scenario.review.state}.`,
        'REQUIRED_STATE_NOT_SCIENTIFICALLY_APPROVED',
      );
    }
    const observer = data.observer.value;
    const starIds = [...(data.stars.value?.keys() ?? [])];
    const evaluation = evaluateProfile(
      {
        executionScope: scope,
        utc: scenario.utc,
        observerPresetId: scenario.observerPresetId,
        starIds: starIds.length > 0 ? starIds : undefined,
        includeDisplayField: true,
      },
      {
        ...(data.leap.value ? { leap: data.leap.value } : {}),
        ...(data.domain.value ? { domain: data.domain.value } : {}),
        ...(data.eop.value ? { eop: data.eop.value } : {}),
        ...(data.skyField.value ? { displayField: data.skyField.value } : {}),
        observers: new Map(observer ? [[observer.presetId, observer]] : []),
        stars: data.stars.value ?? new Map(),
      },
    );
    if (evaluation.outcome !== 'GEOMETRIC_RESULT_PENDING_VALIDATION') {
      throw new LessonError(422, evaluation.outcome, evaluation.detail, evaluation.outcome);
    }
    const directions = new Map<string, GeometricHorizontalDirection>();
    for (const star of evaluation.stars)
      if (star.kind === 'DIRECTION') directions.set(star.starId, star.direction);
    // The display-only background sky (SkyDisplayPolicyV1) surrounds the route stars; it is
    // never a target. Without an accepted field the lesson keeps the route stars only.
    const routeHip = new Set([...data.routeStarByHip.keys()].map((hip) => `hip-${hip}`));
    const background =
      evaluation.display?.status === 'ACCEPTED'
        ? evaluation.display.stars.filter((star) => !routeHip.has(star.starId))
        : [];
    const colorOf = new Map(
      (data.skyField.value?.stars ?? []).map((star) => [star.starId, star.colorIndexBV]),
    );
    const hipOfRoute = new Map([...data.routeStarByHip.entries()].map(([hip, id]) => [id, hip]));
    // Direction targets: True North is azimuth 0; the Qibla is computed for the observer.
    const targetAzimuths = new Map<string, number>();
    for (const direction of content.directions) {
      const definition = direction.definition;
      if (definition.kind === 'TERRESTRIAL_TRUE_NORTH') {
        targetAzimuths.set(direction.stableId, definition.azimuthRadians);
      } else if (observer) {
        const bearing = sphericalInitialBearing(
          {
            latitudeDegrees: observer.geodeticLatitudeDegrees,
            longitudeDegrees: observer.geodeticLongitudeDegrees,
          },
          definition.destination,
        );
        if (bearing.kind === 'BEARING')
          targetAzimuths.set(direction.stableId, bearing.azimuthRadians);
      }
    }
    // A phase uses only its own routes; without a phase, the last phase (the whole way)
    // decides, or every route when the content has no learning path.
    const path = content.learningPath;
    const phase =
      phaseId === null ? path[path.length - 1] : path.find((p) => p.phaseId === phaseId);
    if (phaseId !== null && !phase)
      throw new LessonError(404, 'UNKNOWN_PHASE', `Unknown learning phase ${phaseId}.`);
    if (phaseId !== null && phase && !phase.scenarioIds.includes(scenarioId))
      throw new LessonError(
        422,
        'NO_ELIGIBLE_ROUTE',
        'This night is outside the practice set for this phase.',
      );
    const allowed = phase ? new Set(phase.routeIds) : null;
    const eligibility = evaluateRouteEligibility(
      allowed
        ? { ...content, routes: content.routes.filter((r) => allowed.has(r.stableId)) }
        : content,
      directions,
      scope,
    ).map((entry) => {
      const route = content.routes.find((r) => r.stableId === entry.routeId) as LessonRoute;
      const missing = route.steps
        .filter((step) => step.directionId !== null && !targetAzimuths.has(step.directionId))
        .map((step) => `${step.directionId} has no defined azimuth here`);
      return missing.length === 0
        ? entry
        : { ...entry, eligible: false, reasons: [...entry.reasons, ...missing] };
    });
    const selected = eligibility.find((route) => route.eligible);
    if (!selected) {
      throw new LessonError(
        422,
        'NO_ELIGIBLE_ROUTE',
        eligibility.map((route) => `${route.routeId}: ${route.reasons.join('; ')}`).join(' | '),
      );
    }
    const arabicSky = data.arabicSky;
    const selectedRoute = content.routes.find(
      (r) => r.stableId === selected.routeId,
    ) as LessonRoute;
    const helperRoutes = [selectedRoute.stableId, ...selectedRoute.allowedAlternativeRouteIds];
    const helperPositions = helperRoutes.map((id) => {
      const candidate = content.routes.find((r) => r.stableId === id);
      const patternId = candidate?.steps[0]?.patternId;
      const pattern = content.patterns.find((p) => p.stableId === patternId);
      return figureHorizon(pattern?.memberStarIds ?? [], (star) => directions.get(star)?.enu[2]);
    });
    return {
      registration,
      content,
      scenario,
      observerLabel: observer?.displayLabel ?? '',
      observerLatitudeDegrees: observer?.geodeticLatitudeDegrees ?? 0,
      phaseId: phase?.phaseId ?? null,
      profileId: evaluation.profileId,
      artifactHashes: evaluation.artifactIdentities,
      directions,
      background,
      colorOf,
      hipOfRoute,
      routeStarByHip: data.routeStarByHip,
      route: selectedRoute,
      soleCompleteHelper:
        helperPositions[0] === 'ABOVE' &&
        helperPositions.slice(1).every((p) => p === 'BELOW' || p === 'INTERSECTS'),
      targetAzimuths,
      culture:
        arabicSky.value !== undefined && artifactAccepted(arabicSky, scope)
          ? arabicSky.value
          : null,
    };
  }

  private allStarIds(context: SkyContext): string[] {
    return [...context.directions.keys(), ...context.background.map((star) => star.starId)];
  }

  /** Two eligible choices suffice: the store can always avoid the last issue when possible. */
  private assessmentSkies(example: SkyContext, scope: ExecutionScope): [SkyContext, SkyContext?] {
    const phase = example.content.learningPath.find((p) => p.phaseId === example.phaseId);
    const pool = (phase?.scenarioIds ?? example.content.scenarios.map((s) => s.scenarioId)).filter(
      (id) => id !== example.scenario.scenarioId,
    );
    let first: SkyContext | undefined;
    while (pool.length > 0) {
      const [id] = pool.splice(randomInt(pool.length), 1);
      const preset = example.content.scenarios.find((s) => s.scenarioId === id);
      if (!preset || !contentAccepted(preset.review, scope)) continue;
      try {
        const sky = this.prepare(
          example.registration.datasetId,
          preset.scenarioId,
          scope,
          example.phaseId,
        );
        if (first) return [first, sky];
        first = sky;
      } catch (error) {
        if (!(error instanceof LessonError && error.code === 'NO_ELIGIBLE_ROUTE')) throw error;
      }
    }
    return first ? [first, example] : [example];
  }

  async createLesson(request: {
    datasetId: string;
    scenarioId: string;
    varyScenario?: boolean;
    executionScope: ExecutionScope;
    learnerId: string;
    sessionPurpose: SessionPurposeV2;
    phaseId?: string;
  }): Promise<LessonSessionV2> {
    const { datasetId, scenarioId, executionScope: scope } = request;
    const store = this.store();
    if (!(await store.learnerExists(request.learnerId)))
      throw new LessonError(404, 'UNKNOWN_LEARNER', 'Unknown learner.');
    if (request.sessionPurpose !== 'LEARNING') {
      // BKT-005: evaluation-only sessions need an approved protocol before they exist.
      throw new LessonError(
        422,
        'SESSION_PURPOSE_NOT_ENABLED',
        `${request.sessionPurpose} sessions require an approved evaluation protocol (BKT-005).`,
      );
    }
    const example = this.prepare(datasetId, scenarioId, scope, request.phaseId ?? null);
    if (example.route.steps.length === 0) {
      throw new LessonError(
        422,
        'ORIENTATION_PHASE_NO_ASSESSMENT',
        'This orientation phase finishes in the walkthrough and has no scored assessment.',
      );
    }
    const data = example.registration.dataset;
    if (!learningAccepted(data.learning, scope)) {
      throw new LessonError(
        422,
        'LEARNING_CONFIGURATION_NOT_ACCEPTED',
        `Learning configuration ${data.learning.artifactId} is ${data.learning.status === 'AVAILABLE' ? data.learning.approvalState : data.learning.status} for ${scope}.`,
        'REQUIRED_STATE_NOT_SCIENTIFICALLY_APPROVED',
      );
    }
    const learning: LearningBinding = {
      artifactId: data.learning.artifactId,
      payloadSha256: data.learning.payloadSha256 as string,
      approvalState: data.learning.approvalState,
      configuration: data.learning.value as LearningConfigurationPayload,
    };
    const chain = await store.chain(
      request.learnerId,
      learning.payloadSha256,
      learning.configuration,
    );
    if (chain === null) {
      throw new LessonError(
        422,
        'LEARNING_CONFIGURATION_INCOMPLETE',
        'The learning configuration has no parameter set, so no learner model can be provisioned.',
      );
    }
    const lessonId = randomUUID();
    const [preferred, alternative] = request.varyScenario
      ? this.assessmentSkies(example, scope)
      : [example];
    const selectedId = await store.openSession(
      {
        lessonId,
        learnerId: request.learnerId,
        datasetId,
        scenarioId: preferred.scenario.scenarioId,
        locationName: preferred.observerLabel,
        routeId: preferred.route.stableId,
        startedAt: new Date().toISOString(),
      },
      alternative
        ? { scenarioId: alternative.scenario.scenarioId, routeId: alternative.route.stableId }
        : undefined,
    );
    const context = alternative?.scenario.scenarioId === selectedId ? alternative : preferred;
    const route = context.route;
    const handles = allocateHandles(this.allStarIds(context));
    const session: Session = {
      lessonId,
      learnerId: request.learnerId,
      purpose: request.sessionPurpose,
      datasetId,
      scope,
      context,
      learning,
      handles,
      stepIndex: 0,
      issued: null,
      attempts: new Map(),
    };
    this.issue(session, chain);
    this.remember(session);
    const registration = context.registration;
    return {
      contractVersion: LESSON_CONTRACT_VERSION,
      lessonId,
      learnerId: request.learnerId,
      sessionPurpose: session.purpose,
      datasetId,
      scenario: {
        scenarioId: context.scenario.scenarioId,
        label: context.scenario.label,
        utc: context.scenario.utc,
        ...(context.scenario.skyBucket ? { skyBucket: context.scenario.skyBucket } : {}),
      },
      observerLabel: context.observerLabel,
      routeTitle: route.title,
      routeSkillIds: route.steps
        .map((s) => s.knowledgeComponentId)
        .filter((kc): kc is NonNullable<typeof kc> => kc !== null),
      stars: skyStars(context, handles),
      currentStep: session.issued?.prompt ?? null,
      provenance: {
        profileId: context.profileId,
        executionScope: scope,
        scientificValidationState: 'GEOMETRIC_RESULT_PENDING_VALIDATION',
        contentReviewState: route.review.state,
        learningConfiguration: {
          artifactId: learning.artifactId,
          payloadSha256: learning.payloadSha256,
          approvalState: learning.approvalState,
          mode: learningModeOf(learning.configuration),
        },
        algorithmId: `${PROFILE_V1_ALGORITHM_IDENTITY.algorithmId}@${PROFILE_V1_ALGORITHM_IDENTITY.algorithmVersion}`,
        artifactHashes: context.artifactHashes,
        notices: [registration.notice, ...registration.attributions],
      },
    };
  }

  /**
   * The taught walkthrough for the scenario's route (report storyboard figure 3-5): every
   * frame names its figure, draws its lines and guides, and shows the cited card text. It
   * has its own handles and is never scored, so it reveals nothing about an assessment.
   */
  createWalkthrough(request: {
    datasetId: string;
    scenarioId: string;
    executionScope: ExecutionScope;
    phaseId?: string;
  }): WalkthroughV2 {
    const context = this.prepare(
      request.datasetId,
      request.scenarioId,
      request.executionScope,
      request.phaseId ?? null,
    );
    const fill = placeholderFiller(context);
    const handles = allocateHandles(this.allStarIds(context));
    const handle = (starId: string) => handles.handleOf.get(starId) as string;
    const enuOf = new Map<string, readonly number[]>([
      ...[...context.directions.entries()].map(([id, d]) => [id, d.enu] as const),
      ...context.background.map((star) => [star.starId, star.enu] as const),
    ]);
    const starIdOfHip = (hip: number) => context.routeStarByHip.get(hip) ?? `hip-${hip}`;
    const culture = context.culture;
    const patterns = new Map(context.content.patterns.map((p) => [p.stableId, p]));
    const directionsById = new Map(context.content.directions.map((d) => [d.stableId, d]));
    const frames: WalkthroughFrameV2[] = [];
    // The Qibla bearing of this place, for the compass ring of the direction frames.
    const qiblaDirection = context.content.directions.find(
      (d) => d.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING',
    );
    const qiblaAzimuth =
      qiblaDirection === undefined
        ? null
        : (context.targetAzimuths.get(qiblaDirection.stableId) ?? null);
    const skipped: string[] = [];
    const firstLabel = (labels: readonly CulturalLabel[]) => {
      const arabic = labels.find((l) => l.languageTag === 'ar' && l.script !== null);
      const text =
        labels.find((l) => l.transliteration !== null)?.transliteration ?? labels[0]?.script ?? '';
      return { arabic: arabic?.script ?? null, text };
    };
    const citationReferences = (citations: readonly { sourceId: string; locator: string }[]) =>
      references(citations, false);

    for (const frame of context.route.walkthrough) {
      const focus = frame.focus;
      let built: Omit<WalkthroughFrameV2, 'frameId' | 'instruction'> | null = null;
      let starIds: string[] = [];
      let frameText = frame.instruction;
      if (focus.kind === 'CULTURE_FIGURE' && culture) {
        const figure = culture.figures.find((f) => f.figureId === focus.figureId);
        if (figure && !figure.omittedMembersNotInField?.length) {
          starIds = figure.members.map(starIdOfHip);
          built = {
            title: { arabic: figure.arabic, text: figure.transliteration },
            about: figure.about,
            references: references(figure.aboutSources, figure.compilationEntry !== 'SYNTHETIC'),
            layerNote: null,
            focusHandles: starIds.map(handle),
            focusEnu: [],
            compassRing: null,
            motion: null,
            overlays: [
              { kind: 'FIGURE_LINES', segments: figureLines(context, handles, [figure]) },
              figureNames(context, handles, culture, [figure], []),
            ],
          };
        }
      } else if (focus.kind === 'CULTURE_STAR' && culture) {
        const star = culture.stars.find((s) => s.hip === focus.hip);
        const starEnu = star ? enuOf.get(starIdOfHip(star.hip)) : undefined;
        if (star && focus.dailyPath && starEnu) {
          // A marker star turning along its nightly path: where it rises, is highest and
          // sets. It may start below the horizon; the turning sky brings it up.
          const path = nightlyPath(starEnu, context.observerLatitudeDegrees);
          const id = starIdOfHip(star.hip);
          frameText = fillPathText(frame.instruction, path);
          built = {
            title: { arabic: star.arabic, text: star.transliteration },
            about: star.about,
            references: references(star.aboutSources, true),
            layerNote: null,
            focusHandles: [],
            focusEnu: [
              path.highestEnu,
              ...[path.risingAzimuthRadians, path.settingAzimuthRadians]
                .filter((azimuth): azimuth is number => azimuth !== null)
                .map(horizonEnu),
            ],
            compassRing: { qiblaAzimuthRadians: null },
            motion: { kind: 'POLE_TURNING', radiansPerSecond: SKY_MOTIONS.POLE_TURNING },
            overlays: [
              figureNames(context, handles, culture, [], [star]),
              dailyPathOverlay(handle(id), path),
            ],
          };
        } else if (star) {
          starIds = [starIdOfHip(star.hip)].filter((id) => enuOf.has(id));
          built = {
            title: { arabic: star.arabic, text: star.transliteration },
            about: star.about,
            references: references(star.aboutSources, true),
            layerNote: null,
            focusHandles: starIds.map(handle),
            focusEnu: [],
            compassRing: null,
            motion: null,
            overlays: [figureNames(context, handles, culture, [], [star])],
          };
        }
      } else if (focus.kind === 'PATTERN') {
        const pattern = patterns.get(focus.patternId);
        if (pattern) {
          starIds = [...pattern.memberStarIds];
          built = {
            title: firstLabel(pattern.labels),
            about: pattern.shapeHint,
            references: citationReferences(pattern.membershipCitations),
            layerNote:
              pattern.lineSegmentLayer === 'MODERN_PEDAGOGICAL'
                ? 'Lines: a UFUQ teaching aid.'
                : null,
            focusHandles: starIds.map(handle),
            focusEnu: [],
            compassRing: null,
            motion: null,
            overlays: [outlineOf(pattern, handle)],
          };
        }
      } else if (focus.kind === 'RELATIONSHIP') {
        const relationship = context.content.relationships.find(
          (r) => r.stableId === focus.relationshipId,
        );
        if (relationship) {
          const instruction = relationship.instruction;
          const target =
            relationship.target.kind === 'direction'
              ? directionsById.get(relationship.target.stableId)
              : undefined;
          const targetPattern =
            relationship.target.kind === 'pattern'
              ? patterns.get(relationship.target.stableId)
              : undefined;
          const source = patterns.get(relationship.source.stableId);
          starIds = instructionStarIds(instruction);
          const guide = guideOverlay(context, relationship, 'FULL', handle);
          const azimuth = target ? context.targetAzimuths.get(target.stableId) : undefined;
          const bearingText =
            target?.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING' &&
            azimuth !== undefined &&
            !frame.instruction.includes('{qiblaBearing}')
              ? ` From ${context.observerLabel}, the Qibla is ${degreesMinutes(azimuth)} clockwise from True North.`
              : '';
          built = {
            // A guide between two star figures is titled by both ends; a direction by itself.
            title: target
              ? firstLabel(target.labels)
              : targetPattern && source
                ? {
                    arabic: null,
                    text: `From ${firstLabel(source.labels).text} to ${firstLabel(targetPattern.labels).text}`,
                  }
                : { arabic: null, text: relationship.stableId },
            // The instruction already says how to follow the guide; the card adds only the
            // bearing and any historical context, with that context's own references.
            about:
              `${bearingText.trim()}${relationship.historicalContext ? ` ${relationship.historicalContext.text}` : ''}`.trim() ||
              null,
            references: citationReferences(relationship.historicalContext?.citations ?? []),
            layerNote: null,
            focusHandles: starIds.map(handle),
            focusEnu:
              azimuth === undefined
                ? []
                : azimuth === 0
                  ? [horizonEnu(0)]
                  : [horizonEnu(0), horizonEnu(azimuth)],
            compassRing: target ? { qiblaAzimuthRadians: qiblaAzimuth } : null,
            motion: null,
            // The figure was named in its own frame; its name here would cover the guide.
            overlays: [
              ...(source ? [outlineOf(source, handle, false)] : []),
              ...(guide ? [guide] : []),
            ],
          };
        }
      } else if (focus.kind === 'FIGURE_TURNING' && culture) {
        // The helper turns around the pole through the night; its guide turns with it and
        // keeps leading to al-Jady.
        const figure = culture.figures.find((f) => f.figureId === focus.figureId);
        const jadyHip = culture.guidanceTarget?.hip;
        const jady =
          jadyHip === undefined ? undefined : culture.stars.find((s) => s.hip === jadyHip);
        const relationship = focus.relationshipId
          ? context.content.relationships.find((r) => r.stableId === focus.relationshipId)
          : undefined;
        if (figure && jady && !figure.omittedMembersNotInField?.length) {
          starIds = [...figure.members.map(starIdOfHip), starIdOfHip(jady.hip)];
          const guide = relationship ? guideOverlay(context, relationship, 'FULL', handle) : null;
          const pathEnu =
            focus.pathHip === undefined ? undefined : enuOf.get(starIdOfHip(focus.pathHip));
          const path =
            pathEnu === undefined ? null : nightlyPath(pathEnu, context.observerLatitudeDegrees);
          if (path) frameText = fillPathText(frame.instruction, path);
          built = {
            title: { arabic: null, text: focus.title },
            about: null,
            references: [],
            layerNote: null,
            // Frame the whole circle the figure travels above the horizon around al-Jady,
            // not the figure where it starts (it soon leaves that view).
            focusHandles: [handle(starIdOfHip(jady.hip))],
            focusEnu: [altAzEnu(2, -45), altAzEnu(2, 45), altAzEnu(45, 0)],
            compassRing: null,
            motion: { kind: 'POLE_TURNING', radiansPerSecond: SKY_MOTIONS.POLE_TURNING },
            overlays: [
              { kind: 'FIGURE_LINES', segments: figureLines(context, handles, [figure]) },
              figureNames(context, handles, culture, [figure], [jady]),
              ...(path && focus.pathHip !== undefined
                ? [dailyPathOverlay(handle(starIdOfHip(focus.pathHip)), path)]
                : []),
              ...(guide ? [guide] : []),
            ],
          };
        }
      } else if (focus.kind === 'BACKUP_DIRECTION' && culture) {
        // Bright stars that recover a direction when the learner faces away from the north.
        // The sky turns, so the learner sees where the figure rises and sets, and that its
        // guide holds only while it is up (and, for each guide, only at useful heights).
        // Walkthrough only: display positions, never scored.
        const figure = culture.figures.find((f) => f.figureId === focus.figureId);
        const guide = focus.guide;
        const guideIds =
          guide.kind === 'VERTICAL_FROM_EQUATOR_STAR'
            ? [starIdOfHip(guide.hip)]
            : [starIdOfHip(guide.fromHip), starIdOfHip(guide.throughHip)];
        const pathId = guideIds[guideIds.length - 1] as string;
        const pathEnu = enuOf.get(pathId);
        if (figure && !figure.omittedMembersNotInField?.length && pathEnu) {
          const path = nightlyPath(pathEnu, context.observerLatitudeDegrees);
          let overlay: SkyOverlayV2;
          let focusEnu: [number, number, number][];
          if (guide.kind === 'VERTICAL_FROM_EQUATOR_STAR') {
            overlay = {
              kind: 'VERTICAL_TO_HORIZON',
              relationshipId: frame.frameId,
              fromHandle: handle(pathId),
              layer: 'MODERN_PEDAGOGICAL',
              explanation: '',
              historicalContext: null,
              maximumAltitudeRadians: (guide.maximumAltitudeDegrees * Math.PI) / 180,
            };
            // Face the side where the star is now, or the east where it will rise.
            const west = path.upNow && (pathEnu[0] as number) < 0;
            focusEnu = [
              horizonEnu(west ? (3 * Math.PI) / 2 : Math.PI / 2),
              altAzEnu(35, west ? 270 : 90),
            ];
          } else {
            overlay = {
              kind: 'GUIDE_RAY',
              relationshipId: frame.frameId,
              fromHandle: handle(guideIds[0] as string),
              throughHandle: handle(pathId),
              extensionRatio: guide.extensionRatio,
              stepMarks: 0,
              layer: 'MODERN_PEDAGOGICAL',
              explanation: '',
              minimumAltitudeRadians: (guide.minimumAltitudeDegrees * Math.PI) / 180,
            };
            focusEnu = [horizonEnu(Math.PI), path.highestEnu];
          }
          frameText = fillPathText(frame.instruction, path);
          built = {
            title: { arabic: figure.arabic, text: figure.transliteration },
            about: figure.about,
            references: references(figure.aboutSources, figure.compilationEntry !== 'SYNTHETIC'),
            layerNote: null,
            focusHandles: [],
            focusEnu,
            compassRing: { qiblaAzimuthRadians: null },
            motion: { kind: 'POLE_TURNING', radiansPerSecond: SKY_MOTIONS.POLE_TURNING },
            overlays: [
              { kind: 'FIGURE_LINES', segments: figureLines(context, handles, [figure]) },
              figureNames(context, handles, culture, [figure], []),
              dailyPathOverlay(handle(pathId), path),
              overlay,
            ],
          };
        }
      } else if (focus.kind === 'SKY_MOTION') {
        const pole = poleEnu(context.observerLatitudeDegrees);
        const jadyHip = culture?.guidanceTarget?.hip;
        const jady =
          jadyHip === undefined ? undefined : culture?.stars.find((s) => s.hip === jadyHip);
        const motion = SKY_MOTIONS[focus.motion];
        if (focus.motion === 'POLE_TURNING') {
          if (!jady || !enuOf.has(starIdOfHip(jady.hip))) {
            skipped.push(frame.frameId);
            continue;
          }
          starIds = [starIdOfHip(jady.hip)];
        }
        built = {
          title: { arabic: null, text: focus.title },
          about: focus.motion === 'POLE_TURNING' ? (jady?.about ?? null) : null,
          references:
            focus.motion === 'POLE_TURNING' && jady ? references(jady.aboutSources, true) : [],
          layerNote: null,
          focusHandles: starIds.map(handle),
          focusEnu:
            focus.motion === 'GLOBE_TURNING'
              ? [pole]
              : focus.motion === 'RISING_EAST'
                ? [altAzEnu(20, 90)]
                : focus.motion === 'SETTING_WEST'
                  ? [altAzEnu(20, 270)]
                  : starIds.length > 0
                    ? []
                    : [pole],
          compassRing: null,
          motion: { kind: focus.motion, radiansPerSecond: motion },
          // al-Jady is named while the sky turns, so the learner sees what stays put.
          overlays:
            (focus.motion === 'POLE_TURNING' || focus.motion === 'GLOBE_TURNING') && jady
              ? [figureNames(context, handles, culture as ArabicSkyPayload, [], [jady])]
              : [],
        };
      } else if (focus.kind === 'FOUR_DIRECTIONS') {
        built = {
          title: { arabic: null, text: focus.title },
          about: null,
          references: [],
          layerNote: null,
          focusHandles: [],
          focusEnu: [altAzEnu(0, 0)],
          compassRing: { qiblaAzimuthRadians: null },
          motion: null,
          overlays: [],
        };
      } else if (focus.kind === 'DIRECTION') {
        const direction = directionsById.get(focus.directionId);
        const azimuth = direction ? context.targetAzimuths.get(direction.stableId) : undefined;
        if (direction && azimuth !== undefined) {
          built = {
            title: firstLabel(direction.labels),
            about: null,
            references: [],
            layerNote: null,
            focusHandles: [],
            focusEnu: [horizonEnu(azimuth)],
            compassRing: { qiblaAzimuthRadians: qiblaAzimuth },
            motion: null,
            overlays: [],
          };
        }
      }
      // A direction frame is always "visible"; a star focus must be above the horizon.
      if (
        !built ||
        (starIds.length > 0 && figureHorizon(starIds, (id) => enuOf.get(id)?.[2]) !== 'ABOVE') ||
        (starIds.length === 0 && built.focusEnu.length === 0)
      ) {
        skipped.push(frame.frameId);
        continue;
      }
      const predict = resolvePredictPrompt(frame.predict, context, fill);
      frames.push({
        frameId: frame.frameId,
        instruction: fill(frameText),
        ...built,
        ...(predict ? { predict } : {}),
      });
    }
    const registration = context.registration;
    const activePhase = context.content.learningPath.find((p) => p.phaseId === context.phaseId);
    const compareTarget = context.scenario.compareScenarioId
      ? context.content.scenarios.find((s) => s.scenarioId === context.scenario.compareScenarioId)
      : undefined;
    const compareScenario =
      compareTarget && (!activePhase || activePhase.scenarioIds.includes(compareTarget.scenarioId))
        ? {
            scenarioId: compareTarget.scenarioId,
            label: compareTarget.label,
            utc: compareTarget.utc,
          }
        : null;
    return {
      contractVersion: LESSON_CONTRACT_VERSION,
      walkthroughId: randomUUID(),
      datasetId: request.datasetId,
      phaseId: context.phaseId,
      ...(activePhase?.phaseKind ? { phaseKind: activePhase.phaseKind } : {}),
      hasAssessment: context.route.steps.length > 0,
      scenario: {
        scenarioId: context.scenario.scenarioId,
        label: context.scenario.label,
        utc: context.scenario.utc,
        ...(context.scenario.skyBucket ? { skyBucket: context.scenario.skyBucket } : {}),
      },
      compareScenario,
      observerLabel: context.observerLabel,
      observerLatitudeDegrees: context.observerLatitudeDegrees,
      routeTitle: context.route.title,
      stars: skyStars(context, handles),
      figureLines: culture ? figureLines(context, handles, culture.figures) : [],
      frames,
      skippedFrameIds: skipped,
      provenance: {
        executionScope: request.executionScope,
        contentReviewState: context.route.review.state,
        notices: [registration.notice, ...registration.attributions],
      },
    };
  }

  async submitAnswer(
    lessonId: string,
    stepId: string,
    answer: StepAnswerV2,
    clientTelemetry: { readonly renderedCueIds: readonly string[] } | null = null,
    learnerId: string | null = null,
  ): Promise<StepFeedbackV2> {
    const session = this.sessions.get(lessonId);
    if (!session) throw new LessonError(404, 'UNKNOWN_LESSON', 'Unknown or expired lesson.');
    // An account's lesson answers only to that signed-in account.
    if (session.learnerId.startsWith('u-') && session.learnerId !== learnerId)
      throw new LessonError(404, 'UNKNOWN_LESSON', 'Unknown or expired lesson.');
    const route = session.context.route;
    const step = route.steps[session.stepIndex];
    const issued = session.issued;
    if (!step || !issued)
      throw new LessonError(409, 'LESSON_COMPLETED', 'The lesson is already complete.');
    if (step.stepId !== stepId)
      throw new LessonError(409, 'STALE_STEP', `The current step is ${step.stepId}.`);
    const expectedKind =
      step.taskKind === 'INDICATE_DIRECTION'
        ? 'DIRECTION'
        : step.taskKind === 'SELECT_ALL_PATTERN_MEMBERS'
          ? 'STAR_SET_SELECTION'
          : 'SKY_POINT';
    if (answer.kind !== expectedKind)
      throw new LessonError(400, 'WRONG_ANSWER_KIND', `A ${expectedKind} answer is required.`);

    // Reject delayed evidence before scoring, so a stale attempt reveals nothing.
    const store = this.store();
    const kc = step.knowledgeComponentId;
    const chain = await store.chain(
      session.learnerId,
      session.learning.payloadSha256,
      session.learning.configuration,
    );
    if (
      kc !== null &&
      chain !== null &&
      issued.expectedMasteryRevision !== chain[kc].mastery.masteryRevision
    ) {
      this.issue(session, chain);
      throw new LessonError(
        409,
        'STALE_MASTERY_REVISION',
        'Newer learning evidence exists for this skill; the task was reissued.',
        undefined,
        session.issued?.prompt,
      );
    }

    const attempt = (session.attempts.get(stepId) ?? 0) + 1;
    const scored = this.score(session, step, answer);
    const outcome = scoredOutcomeOf(scored.score);
    const response: ResponseStatus =
      outcome === 'CORRECT'
        ? 'SCORED_CORRECT'
        : outcome === 'INCORRECT'
          ? 'SCORED_INCORRECT'
          : 'SCORED_UNCLASSIFIED';
    const attemptKind = attempt === 1 ? 'FIRST_ATTEMPT' : 'RETRY_AFTER_FEEDBACK';

    let trace: TutoringTraceV2 | null = null;
    let nextChain = chain;
    if (kc !== null && chain !== null) {
      const result = processAttempt(chain, session.learning.configuration, {
        knowledgeComponentId: kc,
        purpose: session.purpose,
        issuedCues: issued.cues,
        response,
        attemptKind,
        accommodations: [],
        clientTelemetry,
        expectedMasteryRevision: issued.expectedMasteryRevision as number,
      });
      if (!result.ok) {
        throw new LessonError(500, 'MODEL_DECISION_FAILED', `${result.failure}: ${result.detail}`);
      }
      trace = traceOf(result.record, response, attemptKind);
      const committed = await store.commit(
        session.learnerId,
        session.learning.payloadSha256,
        kc,
        issued.expectedMasteryRevision as number,
        result.nextState,
        {
          ...trace,
          lessonId,
          stepId,
          datasetId: session.datasetId,
          cueSnapshotId: issued.cues.snapshotId,
          issuedCueIds: issued.cues.cueIds,
          clientTelemetry,
          userAnswer: answerText(answer),
          timeTakenSeconds: Math.max(0, Math.round((Date.now() - issued.issuedAt) / 1000)),
          hintsShown: issued.cues.cueIds.length > 0,
          helperRouteId: route.stableId,
          skyBucket: session.context.scenario.skyBucket ?? null,
          attemptedAt: new Date().toISOString(),
        },
      );
      if (committed === 'STALE_MASTERY_REVISION') {
        const latest = await store.chain(
          session.learnerId,
          session.learning.payloadSha256,
          session.learning.configuration,
        );
        this.issue(session, latest);
        throw new LessonError(
          409,
          'STALE_MASTERY_REVISION',
          'Newer learning evidence exists for this skill; the task was reissued.',
          undefined,
          session.issued?.prompt,
        );
      }
      nextChain = result.nextState;
    }

    const answeredDirection =
      step.directionId === null
        ? undefined
        : session.context.content.directions.find((d) => d.stableId === step.directionId);
    const qiblaAzimuth =
      answeredDirection?.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING'
        ? (session.context.targetAzimuths.get(answeredDirection.stableId) ?? null)
        : null;
    session.attempts.set(stepId, attempt);
    const advance = outcome !== 'INCORRECT';
    if (advance) session.stepIndex += 1;
    this.issue(session, nextChain);
    const completed = session.stepIndex >= route.steps.length;
    if (completed) await store.closeSession(lessonId, new Date().toISOString());
    return {
      contractVersion: LESSON_CONTRACT_VERSION,
      lessonId,
      stepId,
      attempt,
      result: outcome === 'UNCLASSIFIED' ? 'MEASURED_NO_TOLERANCE' : outcome,
      feedback: scored.feedback(outcome),
      ...(outcome === 'CORRECT' && 'nearestStarId' in scored.score && scored.score.nearestStarId
        ? { acceptedStarHandle: session.handles.handleOf.get(scored.score.nearestStarId) as string }
        : {}),
      measurement: scored.measurement,
      overlays: [
        ...(completed ? this.summary(session) : []),
        // A correct Qibla answer shows where the Qibla is (the green line).
        ...(outcome === 'CORRECT' && qiblaAzimuth !== null
          ? [{ kind: 'QIBLA_MARK' as const, azimuthRadians: qiblaAzimuth }]
          : []),
      ],
      nextStep: session.issued?.prompt ?? null,
      completed,
      trace,
    };
  }

  async learnerTrace(learnerId: string) {
    const store = this.store();
    if (!(await store.learnerExists(learnerId)))
      throw new LessonError(404, 'UNKNOWN_LEARNER', 'Unknown learner.');
    return {
      contractVersion: LESSON_CONTRACT_VERSION,
      learnerId,
      identityKind: 'DEVELOPMENT_FIXTURE' as const,
      attempts: await store.attempts(learnerId),
    };
  }

  /** Records completion of an orientation phase (no BKT score update). */
  async completePhase(
    learnerId: string,
    phaseId: string,
  ): Promise<{ completedPhaseIds: readonly string[] }> {
    const store = this.store();
    if (!(await store.learnerExists(learnerId)))
      throw new LessonError(404, 'UNKNOWN_LEARNER', 'Unknown learner.');
    await store.completePhase?.(learnerId, phaseId, new Date().toISOString());
    return { completedPhaseIds: (await store.completedPhases?.(learnerId)) ?? [phaseId] };
  }

  private store(): LearnerStore {
    if (!this.learners) {
      throw new LessonError(
        403,
        'DEVELOPMENT_IDENTITY_DISABLED',
        'No learner identity is available: sign in, or enable the development fixture identity.',
      );
    }
    return this.learners;
  }

  private score(session: Session, step: LessonRouteStep, answer: StepAnswerV2) {
    const content = session.context.content;
    const patterns = new Map(content.patterns.map((p) => [p.stableId, p]));
    if (answer.kind === 'DIRECTION') {
      const direction = content.directions.find((d) => d.stableId === step.directionId);
      const target =
        direction === undefined
          ? undefined
          : session.context.targetAzimuths.get(direction.stableId);
      if (!direction || target === undefined)
        throw new LessonError(500, 'CONTENT_INCONSISTENT', 'Direction missing.');
      // A tolerance exists only when the direction record carries one (IMP-012).
      const measurement: DirectionMeasurement = measureDirectionAnswer(
        answer.azimuthRadians,
        target,
        direction.learnerTolerance,
      );
      const relationship = this.relationship(session, step.guidanceRelationshipId);
      const cueStarId =
        relationship?.instruction.kind === 'VERTICAL_TO_HORIZON'
          ? relationship.instruction.fromStarId
          : null;
      const cueAzimuth =
        cueStarId === null
          ? null
          : (session.context.directions.get(cueStarId)?.azimuthRadians ?? null);
      const name = directionName(direction);
      // Learner feedback states the outcome only; the measured difference stays in the
      // technical measurement and trace (owner request 2026-11-15: no accuracy figures).
      return {
        score: measurement,
        measurement: {
          angularDifferenceRadians: measurement.angularDifferenceRadians,
          targetCueAzimuthRadians: cueAzimuth,
        },
        feedback: (outcome: string) =>
          outcome === 'UNCLASSIFIED'
            ? `${step.successFeedback} No pass mark is set yet.`
            : outcome === 'CORRECT'
              ? `You are facing ${name}.`
              : `You are not facing ${name} yet.`,
      };
    }
    const pattern = patterns.get(step.patternId as string) as SkyPattern;
    const members = new Set(pattern.memberStarIds);
    const starOf = session.handles.starOf;
    if (answer.kind === 'SKY_POINT') {
      // The circle: its radius is the share of the field of view the learner sees drawn.
      const fov = Math.min(MAXIMUM_POINT_FOV, Math.max(MINIMUM_POINT_FOV, answer.fovRadians));
      const tolerance = POINT_CIRCLE_RADIUS_SHARE * fov;
      const accepted = new Map(
        [...members].flatMap((starId) => {
          const enu = session.context.directions.get(starId)?.enu;
          return enu ? [[starId, [enu[0], enu[1], enu[2]] as const] as const] : [];
        }),
      );
      const cosAlt = Math.cos(answer.altitudeRadians);
      const pointed = scorePointedLocation(
        [
          cosAlt * Math.sin(answer.azimuthRadians),
          cosAlt * Math.cos(answer.azimuthRadians),
          Math.sin(answer.altitudeRadians),
        ],
        accepted,
        tolerance,
      );
      const name = firstName(pattern.labels);
      return {
        score: pointed,
        measurement: null,
        feedback: (outcome: string) =>
          outcome === 'CORRECT'
            ? step.successFeedback
            : `${step.retryFeedback} Drag the sky until the circle is on ${name}, then confirm again.`,
      };
    }
    const score: StarSetScore = scoreStarSetSelection(
      answer.starHandles.map((handle) => starOf.get(handle) ?? null),
      members,
    );
    return {
      score,
      measurement: null,
      feedback: (outcome: string) =>
        outcome === 'CORRECT' ? step.successFeedback : step.retryFeedback,
    };
  }

  /** Issues the current step with a fresh cue snapshot from the learner's current state. */
  private issue(session: Session, chain: LearnerModelState | null): void {
    const route = session.context.route;
    const step = route.steps[session.stepIndex];
    if (!step) {
      session.issued = null;
      return;
    }
    const configuration = session.learning.configuration;
    const mode = learningModeOf(configuration);
    const kc = step.knowledgeComponentId;
    const scaffoldState = kc !== null && chain !== null ? chain[kc].scaffoldState : null;
    const configured: readonly CueId[] =
      kc === null || (mode === 'ADAPTIVE' && scaffoldState === null)
        ? []
        : configuredCues(configuration.cueConfiguration, kc, scaffoldState);
    const rendered = this.renderCues(session, step, configured);
    const qiblaStep =
      session.context.content.directions.find((d) => d.stableId === step.directionId)?.definition
        .kind === 'QIBLA_SPHERICAL_INITIAL_BEARING';
    const cueConfiguration = configuration.cueConfiguration;
    const cues: IssuedTaskCues = {
      snapshotId: `cues-${randomBytes(6).toString('hex')}`,
      cueConfigurationId: cueConfiguration.configurationId,
      cueConfigurationVersion: cueConfiguration.configurationVersion,
      scaffoldState: mode === 'ADAPTIVE' ? scaffoldState : null,
      cueIds: rendered.issued,
    };
    session.issued = {
      stepId: step.stepId,
      cues,
      issuedAt: Date.now(),
      expectedMasteryRevision:
        kc !== null && chain !== null ? chain[kc].mastery.masteryRevision : null,
      prompt: {
        stepId: step.stepId,
        stepNumber: session.stepIndex + 1,
        stepCount: route.steps.length,
        taskKind: step.taskKind,
        knowledgeComponentId: kc,
        prompt: session.context.soleCompleteHelper
          ? (step.soleHelperPrompt ?? step.prompt)
          : step.prompt,
        // The Qibla task comes after True North is found, so the learner may know the
        // cardinal points: N, E, S and W and the ring are the instrument, not a cue.
        hideCardinalLabels: qiblaStep
          ? false
          : mode === 'ADAPTIVE'
            ? !rendered.issued.includes('CARDINAL_MARKS')
            : step.taskKind === 'INDICATE_DIRECTION',
        // Once the Qibla skill is mastered (INDEPENDENT) the ring is gone too.
        compassRing:
          (qiblaStep && scaffoldState !== 'INDEPENDENT') ||
          rendered.issued.includes('CARDINAL_MARKS'),
        support: {
          mode,
          scaffoldState: cues.scaffoldState,
          cueSnapshotId: cues.snapshotId,
          cueIds: cues.cueIds,
        },
        overlays: rendered.overlays,
        hints: rendered.hints,
      },
    };
  }

  /** Renders configured cues that apply to this step; only rendered cues are recorded. */
  private renderCues(session: Session, step: LessonRouteStep, cues: readonly CueId[]) {
    const context = session.context;
    const handle = (starId: string) => session.handles.handleOf.get(starId) as string;
    const overlays: SkyOverlayV2[] = [];
    const hints: string[] = [];
    const issued: CueId[] = [];
    const pattern =
      step.patternId === null
        ? undefined
        : context.content.patterns.find((p) => p.stableId === step.patternId);
    const relationship = this.relationship(session, step.guidanceRelationshipId);
    const source =
      relationship === undefined
        ? undefined
        : context.content.patterns.find((p) => p.stableId === relationship.source.stableId);
    const direction =
      step.directionId === null
        ? undefined
        : context.content.directions.find((d) => d.stableId === step.directionId);
    const qiblaAzimuth =
      direction?.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING'
        ? context.targetAzimuths.get(direction.stableId)
        : undefined;
    const culture = context.culture;
    for (const cue of cues) {
      let applied = false;
      if (cue === 'TARGET_OUTLINE' && pattern) {
        overlays.push(outlineOf(pattern, handle));
        applied = true;
      } else if (cue === 'SHAPE_HINT_TEXT' && pattern) {
        hints.push(pattern.shapeHint);
        applied = true;
      } else if (cue === 'SOURCE_PATTERN_OUTLINE' && source) {
        overlays.push(outlineOf(source, handle));
        applied = true;
      } else if ((cue === 'GUIDE_LINE_FULL' || cue === 'GUIDE_LINE_PARTIAL') && relationship) {
        const guide = guideOverlay(
          context,
          relationship,
          cue === 'GUIDE_LINE_FULL' ? 'FULL' : 'PARTIAL',
          handle,
        );
        if (guide) {
          overlays.push(guide);
          applied = true;
        }
      } else if (cue === 'SOURCE_STAR_LABEL' && relationship && source) {
        overlays.push({
          kind: 'STAR_LABEL',
          // The first star the guide starts from (the first stroke's for converging strokes).
          handle: handle(instructionStarIds(relationship.instruction)[0] as string),
          labels: labelsOf(source.labels),
        });
        applied = true;
      } else if (cue === 'FIGURE_LINES' && culture) {
        overlays.push({
          kind: 'FIGURE_LINES',
          segments: figureLines(context, session.handles, culture.figures),
        });
        applied = true;
      } else if (cue === 'FIGURE_NAMES' && culture) {
        overlays.push(
          figureNames(
            context,
            session.handles,
            culture,
            culture.figures,
            culture.stars.filter(
              (star) => star.labelOnSky || culture.guidanceTarget?.hip === star.hip,
            ),
          ),
        );
        applied = true;
      } else if (cue === 'CARDINAL_MARKS') {
        applied = true; // rendered by the scene's horizon letters (hideCardinalLabels false)
      } else if (cue === 'QIBLA_ARC_FULL' && relationship && qiblaAzimuth !== undefined) {
        const guide = guideOverlay(context, relationship, 'FULL', handle);
        if (guide) {
          overlays.push(guide);
          applied = true;
        }
      } else if (cue === 'QIBLA_BEARING_TEXT' && qiblaAzimuth !== undefined) {
        hints.push(`The Qibla here is ${degreesMinutes(qiblaAzimuth)} clockwise from True North.`);
        applied = true;
      }
      if (applied) issued.push(cue);
    }
    return { overlays, hints, issued };
  }

  private remember(session: Session) {
    if (this.sessions.size >= this.maxSessions) {
      const oldest = this.sessions.keys().next().value;
      if (oldest !== undefined) this.sessions.delete(oldest);
    }
    this.sessions.set(session.lessonId, session);
  }

  private relationship(session: Session, id: string | null): GuidanceRelationship | undefined {
    return id === null
      ? undefined
      : session.context.content.relationships.find((r) => r.stableId === id);
  }

  /** Route summary shown after completion: every pattern outline and full guide. */
  private summary(session: Session): SkyOverlayV2[] {
    const handle = (starId: string) => session.handles.handleOf.get(starId) as string;
    const overlays: SkyOverlayV2[] = [];
    const content = session.context.content;
    for (const step of session.context.route.steps) {
      const pattern =
        step.patternId === null
          ? undefined
          : content.patterns.find((p) => p.stableId === step.patternId);
      if (pattern) overlays.push(outlineOf(pattern, handle));
      const relationship = this.relationship(session, step.guidanceRelationshipId);
      const guide = relationship
        ? guideOverlay(session.context, relationship, 'FULL', handle)
        : null;
      // The Qibla is shown by its green line (QIBLA_MARK), not the orange arc.
      if (guide && guide.kind !== 'HORIZON_ARC') overlays.push(guide);
    }
    return overlays;
  }
}

function answerText(answer: StepAnswerV2): string {
  if (answer.kind === 'DIRECTION') return `azimuth ${answer.azimuthRadians.toFixed(6)} rad`;
  if (answer.kind === 'SKY_POINT')
    return `point az ${answer.azimuthRadians.toFixed(5)} alt ${answer.altitudeRadians.toFixed(5)} fov ${answer.fovRadians.toFixed(4)} rad`;
  return `handles ${answer.starHandles.join(',')}`;
}

/** The name a learner knows a pattern by: its transliteration, else its script. */
function firstName(labels: readonly CulturalLabel[]): string {
  return (
    labels.find((l) => l.transliteration !== null)?.transliteration ??
    labels[0]?.script ??
    'the pattern'
  );
}

const DEG_RADIANS = Math.PI / 180;
/** The reported field of view is clamped before it sets the circle's radius. */
const MINIMUM_POINT_FOV = 2 * DEG_RADIANS;
const MAXIMUM_POINT_FOV = 120 * DEG_RADIANS;

/** The pattern outline; named = false leaves out its name (already given in an earlier frame). */
function outlineOf(
  pattern: SkyPattern,
  handle: (starId: string) => string,
  named = true,
): SkyOverlayV2 {
  return {
    kind: 'PATTERN_OUTLINE',
    patternId: pattern.stableId,
    segments: pattern.lineSegments.map((s) => [handle(s.fromStarId), handle(s.toStarId)] as const),
    memberHandles: pattern.memberStarIds.map(handle),
    labels: named ? labelsOf(pattern.labels) : [],
    lineLayer: pattern.lineSegmentLayer,
  };
}

function guideOverlay(
  context: SkyContext,
  relationship: GuidanceRelationship,
  extent: 'FULL' | 'PARTIAL',
  handle: (starId: string) => string,
): SkyOverlayV2 | null {
  const instruction = relationship.instruction;
  if (instruction.kind === 'HORIZON_TURN_FROM_NORTH') {
    // The arc ends on the answer itself, so it has no partial form.
    const target =
      relationship.target.kind === 'direction'
        ? context.targetAzimuths.get(relationship.target.stableId)
        : undefined;
    if (extent === 'PARTIAL' || target === undefined) return null;
    return {
      kind: 'HORIZON_ARC',
      relationshipId: relationship.stableId,
      fromAzimuthRadians: 0,
      toAzimuthRadians: target,
      label: `Qibla ${degreesMinutes(target)}`,
      explanation: relationship.explanation,
    };
  }
  if (instruction.kind === 'VERTICAL_TO_HORIZON') {
    // The vertical ends on the answer itself, so it has no partial form.
    if (extent === 'PARTIAL') return null;
    return {
      kind: 'VERTICAL_TO_HORIZON',
      relationshipId: relationship.stableId,
      fromHandle: handle(instruction.fromStarId),
      layer: relationship.layer,
      explanation: relationship.explanation,
      historicalContext: relationship.historicalContext?.text ?? null,
    };
  }
  if (
    instruction.kind === 'STRAIGHT_RATIO_EXTENSION' ||
    instruction.kind === 'CONVERGING_STROKES_EXTENSION'
  ) {
    // The fading cue draws the same unbent line half as far, without its step marks.
    const extensionRatio =
      extent === 'PARTIAL' ? instruction.extensionRatio * 0.5 : instruction.extensionRatio;
    const stepMarks = extent === 'PARTIAL' ? 0 : (instruction.stepMarks ?? 0);
    if (instruction.kind === 'STRAIGHT_RATIO_EXTENSION')
      return {
        kind: 'GUIDE_RAY',
        relationshipId: relationship.stableId,
        fromHandle: handle(instruction.fromStarId),
        throughHandle: handle(instruction.throughStarId),
        extensionRatio,
        stepMarks,
        layer: relationship.layer,
        explanation: relationship.explanation,
      };
    return {
      kind: 'GUIDE_CONVERGENCE',
      relationshipId: relationship.stableId,
      strokes: instruction.strokes.map(
        ([from, through]) => [handle(from), handle(through)] as const,
      ),
      throughHandle: handle(instruction.throughStarId),
      extensionRatio,
      stepMarks,
      layer: relationship.layer,
      explanation: relationship.explanation,
    };
  }
  if (extent === 'PARTIAL') {
    const from = context.directions.get(instruction.fromStarId)?.enu;
    const to = context.directions.get(instruction.toStarId)?.enu;
    if (!from || !to) return null;
    // The great-circle midpoint is the normalized sum; nearly opposite stars have none.
    const sum = [from[0] + to[0], from[1] + to[1], from[2] + to[2]] as const;
    const length = Math.hypot(...sum);
    if (!(length > 1e-6)) return null;
    return {
      kind: 'GUIDE_ARC_PARTIAL',
      relationshipId: relationship.stableId,
      fromHandle: handle(instruction.fromStarId),
      endEnu: [sum[0] / length, sum[1] / length, sum[2] / length],
      layer: relationship.layer,
      explanation: relationship.explanation,
    };
  }
  return {
    kind: 'GUIDE_ARC',
    relationshipId: relationship.stableId,
    handles: instructionStarIds(instruction).map(handle),
    layer: relationship.layer,
    explanation: relationship.explanation,
  };
}

function resolvePredictPrompt(
  predict: import('@ufuq/catalogue-schema').WalkthroughPredictPrompt | undefined,
  context: SkyContext,
  fill: (text: string) => string,
): import('@ufuq/contracts').WalkthroughPredictV2 | null {
  if (!predict) return null;
  let answerIndex = predict.answerIndex ?? 0;
  if (predict.dynamicAnswer === 'ACTIVE_NORTHERN_HELPER') {
    const banat = context.content.patterns.find(
      (p) => p.stableId === 'pattern-banat-nash-al-kubra',
    );
    const kursi = context.content.patterns.find((p) => p.stableId === 'pattern-al-kaff-al-khadib');
    const banatUp =
      banat !== undefined &&
      figureHorizon(banat.memberStarIds, (id) => context.directions.get(id)?.enu[2]) === 'ABOVE';
    const kursiUp =
      kursi !== undefined &&
      figureHorizon(kursi.memberStarIds, (id) => context.directions.get(id)?.enu[2]) === 'ABOVE';
    // Choices order: [Banat Na'sh, Dhat al-Kursi, Neither]
    answerIndex = banatUp ? 0 : kursiUp ? 1 : Math.min(2, predict.choices.length - 1);
  }
  return {
    question: fill(predict.question),
    choices: predict.choices.map(fill),
    answerIndex,
    reveal: fill(predict.reveal),
  };
}

export type { ScenarioPreset };

const DEG_TEXT = (radians: number) => `${((radians * 180) / Math.PI).toFixed(1)}°`;

/** Animation speeds: one turn of the sky in 24 s (globe, pole) or 40 s (horizon). */
const SKY_MOTIONS = {
  GLOBE_TURNING: (2 * Math.PI) / 24,
  RISING_EAST: (2 * Math.PI) / 40,
  SETTING_WEST: (2 * Math.PI) / 40,
  POLE_TURNING: (2 * Math.PI) / 24,
} as const;

/** The 16 compass points, from north clockwise, for the nightly-path text. */
const COMPASS_POINTS = [
  'north',
  'north-north-east',
  'north-east',
  'east-north-east',
  'east',
  'east-south-east',
  'south-east',
  'south-south-east',
  'south',
  'south-south-west',
  'south-west',
  'west-south-west',
  'west',
  'west-north-west',
  'north-west',
  'north-north-west',
] as const;

const compassPoint = (azimuth: number): string =>
  COMPASS_POINTS[Math.round(((azimuth * 180) / Math.PI / 22.5 + 16) % 16) % 16] as string;

/** Length of one turn of the stars (a sidereal day) in hours. */
const SIDEREAL_DAY_HOURS = 23.9345;

/**
 * The nightly path of a star as the sky turns about the pole: the circle it travels,
 * where it crosses the geometric horizon (rising in the east half, setting in the west),
 * its highest point on the north-south line and how long it is up. Display geometry only.
 */
export function nightlyPath(
  enu: readonly number[],
  latitudeDegrees: number,
): {
  axisEnu: [number, number, number];
  risingAzimuthRadians: number | null;
  settingAzimuthRadians: number | null;
  highestEnu: [number, number, number];
  hoursUp: number;
  upNow: boolean;
} {
  const pole = poleEnu(latitudeDegrees);
  const star: [number, number, number] = [enu[0] as number, enu[1] as number, enu[2] as number];
  const along = star[0] * pole[0] + star[1] * pole[1] + star[2] * pole[2];
  const r = star.map((v, k) => v - along * (pole[k] as number));
  const q = [
    pole[1] * (r[2] as number) - pole[2] * (r[1] as number),
    pole[2] * (r[0] as number) - pole[0] * (r[2] as number),
    pole[0] * (r[1] as number) - pole[1] * (r[0] as number),
  ];
  const at = (theta: number) =>
    [0, 1, 2].map(
      (k) =>
        along * (pole[k] as number) +
        (r[k] as number) * Math.cos(theta) +
        (q[k] as number) * Math.sin(theta),
    ) as [number, number, number];
  // Height along the circle: along * pole_up + r_up cos(theta) + q_up sin(theta).
  const centre = along * pole[2];
  const swing = Math.hypot(r[2] as number, q[2] as number);
  const top = Math.atan2(q[2] as number, r[2] as number);
  const highestEnu = roundedEnu(at(top));
  const upNow = star[2] > 0;
  if (swing < 1e-12 || Math.abs(centre) >= swing) {
    return {
      axisEnu: pole,
      risingAzimuthRadians: null,
      settingAzimuthRadians: null,
      highestEnu,
      hoursUp: centre > 0 ? SIDEREAL_DAY_HOURS : 0,
      upNow,
    };
  }
  const half = Math.acos(-centre / swing);
  const azimuthOf = (point: readonly number[]) => {
    const azimuth = Math.atan2(point[0] as number, point[1] as number);
    return azimuth < 0 ? azimuth + 2 * Math.PI : azimuth;
  };
  const crossings = [at(top + half), at(top - half)];
  const rising = crossings.find((point) => point[0] > 0) ?? (crossings[0] as number[]);
  const setting = crossings.find((point) => point !== rising) as number[];
  return {
    axisEnu: pole,
    risingAzimuthRadians: azimuthOf(rising),
    settingAzimuthRadians: azimuthOf(setting),
    highestEnu,
    hoursUp: (half / Math.PI) * SIDEREAL_DAY_HOURS,
    upNow,
  };
}

/** The nightly path of one star as an overlay. */
function dailyPathOverlay(handle: string, path: ReturnType<typeof nightlyPath>): SkyOverlayV2 {
  return {
    kind: 'DAILY_PATH',
    handle,
    axisEnu: path.axisEnu,
    risingAzimuthRadians: path.risingAzimuthRadians,
    settingAzimuthRadians: path.settingAzimuthRadians,
    highestEnu: path.highestEnu,
  };
}

/** Fills the nightly-path placeholders of a frame instruction. */
function fillPathText(text: string, path: ReturnType<typeof nightlyPath>): string {
  const highest = Math.asin(path.highestEnu[2]);
  const highestSide = path.highestEnu[1] >= 0 ? 'north' : 'south';
  return text
    .replaceAll(
      '{pathRises}',
      path.risingAzimuthRadians === null ? 'nowhere' : compassPoint(path.risingAzimuthRadians),
    )
    .replaceAll(
      '{pathSets}',
      path.settingAzimuthRadians === null ? 'nowhere' : compassPoint(path.settingAzimuthRadians),
    )
    .replaceAll(
      '{pathHighest}',
      `due ${highestSide}, about ${Math.round((highest * 180) / Math.PI)}° above the horizon`,
    )
    .replaceAll('{pathHours}', String(Math.round(path.hoursUp)))
    .replaceAll(
      '{pathNow}',
      path.upNow
        ? 'In this sky it starts above the horizon.'
        : 'In this sky it starts below the horizon: watch for it to rise.',
    );
}

/** The north celestial pole as a unit east-north-up vector for a latitude (degrees). */
function poleEnu(latitudeDegrees: number): [number, number, number] {
  const phi = (latitudeDegrees * Math.PI) / 180;
  return roundedEnu([0, Math.cos(phi), Math.sin(phi)]);
}

function altAzEnu(altitudeDegrees: number, azimuthDegrees: number): [number, number, number] {
  const alt = (altitudeDegrees * Math.PI) / 180;
  const az = (azimuthDegrees * Math.PI) / 180;
  return roundedEnu([Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)]);
}

/**
 * Fills a walkthrough instruction's placeholders for the scenario's own place and time
 * (docs/LEARNING_PATH.md: relative, never regional).
 */
function placeholderFiller(context: SkyContext): (text: string) => string {
  const latitude = context.observerLatitudeDegrees;
  const latitudeText = `${Math.abs(latitude).toFixed(1)}° ${latitude >= 0 ? 'N' : 'S'}`;
  const jadyHip = context.culture?.guidanceTarget?.hip ?? null;
  const jadyStarId = jadyHip === null ? undefined : context.routeStarByHip.get(jadyHip);
  const jadyEnu = jadyStarId === undefined ? undefined : context.directions.get(jadyStarId)?.enu;
  const jadyAltitude = jadyEnu ? Math.asin(jadyEnu[2] as number) : null;
  const pole = poleEnu(latitude);
  const jadyPoleOffset = jadyEnu
    ? Math.acos(
        Math.min(
          1,
          (jadyEnu[0] as number) * pole[0] +
            (jadyEnu[1] as number) * pole[1] +
            (jadyEnu[2] as number) * pole[2],
        ),
      )
    : null;
  const jadyNote =
    'The simulator shows a clear horizon. Buildings, trees or haze can hide stars outdoors.';
  // The helper figures are the first patterns of the last phase's routes (the whole way).
  const lastPhase = context.content.learningPath[context.content.learningPath.length - 1];
  const helpers = (lastPhase?.routeIds ?? [])
    .map((id) => context.content.routes.find((r) => r.stableId === id))
    .map((route) => route?.steps.find((s) => s.taskKind === 'IDENTIFY_PATTERN_MEMBER')?.patternId)
    .map((id) => context.content.patterns.find((p) => p.stableId === id))
    .filter((p): p is SkyPattern => p !== undefined)
    .map((pattern) => {
      const position = figureHorizon(
        pattern.memberStarIds,
        (id) => context.directions.get(id)?.enu[2],
      );
      const name = firstName(pattern.labels);
      if (position === 'UNAVAILABLE') return '';
      if (position === 'ABOVE') return `All of ${name} is above the horizon.`;
      if (position === 'BELOW') return `${name} is below the horizon.`;
      return `The horizon cuts across ${name}.`;
    });
  const helpersTonight = helpers.filter(Boolean).join(' ');
  const qibla = context.content.directions.find(
    (d) => d.definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING',
  );
  const qiblaAzimuth = qibla ? context.targetAzimuths.get(qibla.stableId) : undefined;
  const values: Record<string, string> = {
    place: context.observerLabel,
    latitude: latitudeText,
    jadyAltitude: jadyAltitude === null ? 'an unknown height' : DEG_TEXT(jadyAltitude),
    jadyPoleOffset: jadyPoleOffset === null ? 'a small angle' : DEG_TEXT(jadyPoleOffset),
    jadyNote,
    helpersTonight,
    qiblaBearing: qiblaAzimuth === undefined ? 'a fixed angle' : degreesMinutes(qiblaAzimuth),
    qiblaTurn: qiblaAzimuth === undefined ? '' : turnFromNorth(qiblaAzimuth),
    qiblaWestOfNorth:
      qiblaAzimuth === undefined ? 'a fixed angle' : degreesMinutes(2 * Math.PI - qiblaAzimuth),
  };
  return (text) =>
    text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match).replace(/\s+$/, '');
}
