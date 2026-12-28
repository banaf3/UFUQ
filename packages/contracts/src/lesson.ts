/**
 * Versioned lesson API contracts (v2, Phase 3). The browser receives render data, the
 * current prompt and the server-issued cue snapshot; route eligibility, targets,
 * correctness, tolerances, mastery and scaffold decisions stay on the server (IMP-004).
 * Star handles are opaque per-lesson identifiers. v2 replaces v1 (no released client
 * depended on v1): it adds the learner, the session purpose, adaptive cue snapshots, the
 * set-selection answer and the technical model trace.
 */

export type LessonContractVersion = 'lesson.v2';
export const LESSON_CONTRACT_VERSION: LessonContractVersion = 'lesson.v2';

export type LessonExecutionScope =
  'SCIENTIFIC_PROFILE_V1' | 'REVIEW_PREVIEW' | 'SYNTHETIC_TECHNICAL_FIXTURE';

/** Session purpose is recorded independently of assistance (BKT-005). */
export type SessionPurposeV2 = 'PRE_TEST' | 'LEARNING' | 'POST_TEST' | 'RECALL';

/**
 * Radius of the answer circle as a share of the field of view, which spans the smaller side
 * of the sky view (so the circle is this share of that side). The web draws the circle with
 * it and the server scores with it, so what the learner sees is what is scored.
 */
export const POINT_CIRCLE_RADIUS_SHARE = 0.04;

export type KnowledgeComponentIdV2 = 'KC-01' | 'KC-02' | 'KC-03' | 'KC-04' | 'KC-05';
export type ScaffoldStateV2 = 'GUIDED' | 'FADING' | 'INDEPENDENT';

export interface DatasetSummaryV2 {
  readonly datasetId: string;
  readonly title: string;
  readonly executionScopes: readonly LessonExecutionScope[];
  readonly approvalSummary: readonly { readonly artifactId: string; readonly state: string }[];
  readonly scenarios: readonly {
    readonly scenarioId: string;
    readonly label: string;
    readonly utc: string;
  }[];
  readonly learningMode: 'ADAPTIVE' | 'NON_ADAPTIVE' | 'UNAVAILABLE';
  /** The activated time domain for free sky exploration, when the dataset has one. */
  readonly supportedDomain: {
    readonly earliest: string;
    readonly earliestBoundary: string;
    readonly latest: string;
    readonly latestBoundary: string;
  } | null;
  readonly observerLabel: string;
  readonly notice: string;
  /** The learning path (docs/LEARNING_PATH.md), in order; empty when the data has none. */
  readonly learningPath: readonly LearningPhaseV2[];
  /** Short learner-facing names of the ring skills, by knowledge component. */
  readonly skillLabels: Readonly<Record<string, string>>;
  /** Cities whose sky can be shown now or on a random night; empty for a dataset without. */
  readonly places: readonly TeachingPlaceV2[];
}

/** A city of the teaching sky (IMP-029). */
export interface TeachingPlaceV2 {
  readonly placeId: string;
  readonly name: string;
  readonly country: string;
  readonly latitudeDegrees: number;
  readonly longitudeDegrees: number;
  /** IANA time zone, for showing local time. */
  readonly timeZone: string;
}

/** The sky to teach with: this moment, or a random dark night. There is no date picker. */
export type NightModeV2 = 'LIVE' | 'RANDOM';

export interface CreateNightRequestV2 {
  readonly contractVersion: LessonContractVersion;
  readonly datasetId: string;
  readonly executionScope: LessonExecutionScope;
  readonly placeId: string;
  readonly when: NightModeV2;
  /** The phase to teach: a random night then has its stars well up. */
  readonly phaseId?: string;
}

export interface NightV2 {
  readonly contractVersion: LessonContractVersion;
  /** Use as the scenarioId of a sky, walkthrough or lesson request. */
  readonly scenarioId: string;
  readonly placeId: string;
  readonly when: NightModeV2;
  readonly utc: string;
  /** Local date and time at the place. */
  readonly label: string;
  readonly light: 'NIGHT' | 'TWILIGHT' | 'DAY';
  /** False when the phase's stars are not well up at this moment (LIVE only). */
  readonly ready: boolean;
  /** One plain sentence for the learner about this sky, or null when nothing needs saying. */
  readonly note: string | null;
}

export type LearningPhaseKindV2 = 'ORIENTATION' | 'SKILL' | 'CAPSTONE';

export interface LearningPhaseV2 {
  readonly phaseId: string;
  readonly order: number;
  readonly title: string;
  readonly goal: string;
  /** ORIENTATION is completion-only (no scored BKT steps); SKILL and CAPSTONE are scored. */
  readonly phaseKind?: LearningPhaseKindV2;
  /** The skills the phase assesses, one ring segment each in ring order (empty for ORIENTATION). */
  readonly ringSkillIds: readonly KnowledgeComponentIdV2[];
  /** Earlier skills that may come back here as one quick review question (IMP-035). */
  readonly reviewSkillIds?: readonly KnowledgeComponentIdV2[];
  /** Number of distinct helper families needed for an unaided CAPSTONE pass (route IDs stay server-side). */
  readonly capstoneTargetCount?: number;
  /** Scenarios the phase is practised in. */
  readonly scenarioIds: readonly string[];
}

export interface DatasetListResponseV2 {
  readonly contractVersion: LessonContractVersion;
  readonly datasets: readonly DatasetSummaryV2[];
  /** Whether this server composition offers the development fixture identity (IMP-016). */
  readonly developmentIdentityEnabled: boolean;
}

/** IMP-016 development fixture identity: non-production, in memory, never an account. */
export interface DevelopmentLearnerV2 {
  readonly contractVersion: LessonContractVersion;
  readonly learnerId: string;
  readonly identityKind: 'DEVELOPMENT_FIXTURE';
  readonly notice: string;
}

export interface CreateLessonRequestV2 {
  readonly contractVersion: LessonContractVersion;
  readonly datasetId: string;
  readonly scenarioId: string;
  /** Request a fresh assessment sky. scenarioId identifies the worked example. */
  readonly varyScenario?: boolean;
  readonly executionScope: LessonExecutionScope;
  readonly learnerId: string;
  readonly sessionPurpose: SessionPurposeV2;
  /** The learning-path phase whose routes the lesson uses; absent: the whole way. */
  readonly phaseId?: string;
}

export interface SkyStarV2 {
  readonly handle: string;
  /** Unit east, north, up direction (geometric, no refraction). */
  readonly enu: readonly [number, number, number];
  readonly visualMagnitude: number | null;
  /** Johnson B-V for star colour; null when unknown. */
  readonly colorIndexBV: number | null;
  readonly belowGeometricHorizon: boolean;
}

export interface OverlayLabelV2 {
  readonly languageTag: string;
  readonly script: string | null;
  readonly transliteration: string | null;
  readonly gloss: string | null;
  readonly layer: string;
}

export type SkyOverlayV2 =
  | {
      readonly kind: 'PATTERN_OUTLINE';
      readonly patternId: string;
      readonly segments: readonly (readonly [string, string])[];
      readonly memberHandles: readonly string[];
      readonly labels: readonly OverlayLabelV2[];
      readonly lineLayer: string;
    }
  | {
      readonly kind: 'GUIDE_ARC';
      readonly relationshipId: string;
      readonly handles: readonly string[];
      readonly layer: string;
      readonly explanation: string;
    }
  | {
      /**
       * Unbent great-circle extension from fromHandle through throughHandle, extended by
       * extensionRatio times their angular gap and clipped cleanly at the geometric horizon
       * (u >= 0). Never bends toward the target star or dangles below the horizon.
       */
      readonly kind: 'GUIDE_RAY';
      readonly relationshipId: string;
      readonly fromHandle: string;
      readonly throughHandle: string;
      readonly extensionRatio: number;
      readonly layer: string;
      readonly explanation: string;
    }
  | {
      /**
       * Two strokes of a figure extended forward until they cross, then one unbent ray from
       * the crossing straight through throughHandle, extended by extensionRatio times the
       * crossing-to-star gap and clipped at the geometric horizon.
       */
      readonly kind: 'GUIDE_CONVERGENCE';
      readonly relationshipId: string;
      readonly strokes: readonly (readonly [fromHandle: string, throughHandle: string])[];
      readonly throughHandle: string;
      readonly extensionRatio: number;
      readonly layer: string;
      readonly explanation: string;
    }
  | {
      /**
       * Fading cue: the first half of the guide, from its start star to a server-computed
       * direction. The target handle is never sent, so the client cannot reveal it.
       */
      readonly kind: 'GUIDE_ARC_PARTIAL';
      readonly relationshipId: string;
      readonly fromHandle: string;
      /** Unit east, north, up direction where the partial guide ends. */
      readonly endEnu: readonly [number, number, number];
      readonly layer: string;
      readonly explanation: string;
    }
  | {
      readonly kind: 'VERTICAL_TO_HORIZON';
      readonly relationshipId: string;
      readonly fromHandle: string;
      readonly layer: string;
      readonly explanation: string;
      readonly historicalContext: string | null;
    }
  | {
      /**
       * The nightly path of one star as the sky turns: the circle it travels around the
       * pole, where it rises, where it is highest and where it sets. It stays put while the
       * sky turns, so the turning star runs along it. Azimuths are null when the star never
       * crosses the horizon.
       */
      readonly kind: 'DAILY_PATH';
      readonly handle: string;
      /** The turning axis (the north celestial pole) as a unit east, north, up vector. */
      readonly axisEnu: readonly [number, number, number];
      readonly risingAzimuthRadians: number | null;
      readonly settingAzimuthRadians: number | null;
      /** Where the path is highest (on the north-south line), unit east, north, up. */
      readonly highestEnu: readonly [number, number, number];
    }
  | {
      readonly kind: 'STAR_LABEL';
      readonly handle: string;
      readonly labels: readonly OverlayLabelV2[];
    }
  | {
      /**
       * Every figure line of the sky culture, without names (cue FIGURE_LINES). The target
       * figure is one of many, so the lines orient without naming the answer.
       */
      readonly kind: 'FIGURE_LINES';
      readonly segments: readonly (readonly [string, string])[];
    }
  | {
      /** Names of every figure and named star, the target included (cue FIGURE_NAMES). */
      readonly kind: 'FIGURE_NAMES';
      readonly figures: readonly {
        readonly memberHandles: readonly string[];
        readonly arabic: string;
        readonly transliteration: string;
        /** True for figures nested inside a larger one (drawn smaller). */
        readonly child: boolean;
      }[];
      readonly stars: readonly {
        readonly handle: string;
        readonly arabic: string;
        readonly transliteration: string;
        /** The culture's guidance target (al-Jady), named in bold. */
        readonly guidanceTarget: boolean;
      }[];
    }
  | {
      /**
       * Where the Qibla is: a green vertical line on the horizon, fading at both ends. Sent
       * only after a correct Qibla answer (never as a cue), and in the walkthrough.
       */
      readonly kind: 'QIBLA_MARK';
      readonly azimuthRadians: number;
    }
  | {
      /**
       * The figure being taught, drawn brighter than the rest: thick lines and a halo on
       * each of its stars.
       */
      readonly kind: 'FIGURE_HIGHLIGHT';
      readonly segments: readonly (readonly [string, string])[];
      readonly memberHandles: readonly string[];
    }
  | {
      /** One star the text talks about, ringed and labelled with the words the text uses. */
      readonly kind: 'STAR_CALLOUT';
      readonly handle: string;
      readonly text: string;
      readonly tone: 'GOLD' | 'ORANGE' | 'BLUE';
    }
  | {
      /** Named points on the horizon, for finding a direction by halving a quarter turn. */
      readonly kind: 'HORIZON_MARKS';
      readonly marks: readonly {
        readonly azimuthRadians: number;
        readonly text: string;
        readonly target: boolean;
      }[];
    }
  | {
      /** The turn along the horizon from True North to a direction (cue QIBLA_ARC_FULL). */
      readonly kind: 'HORIZON_ARC';
      readonly relationshipId: string;
      readonly fromAzimuthRadians: number;
      readonly toAzimuthRadians: number;
      readonly label: string;
      readonly explanation: string;
    };

export type LessonTaskKindV2 =
  | 'IDENTIFY_PATTERN_MEMBER'
  | 'SELECT_ALL_PATTERN_MEMBERS'
  | 'IDENTIFY_TARGET_STAR'
  | 'INDICATE_DIRECTION';

/** The cue snapshot the server issued for this task: the only source of assistance. */
export interface IssuedSupportV2 {
  readonly mode: 'ADAPTIVE' | 'NON_ADAPTIVE';
  /** Null when no adaptive scaffold policy is approved (fixed presentation). */
  readonly scaffoldState: ScaffoldStateV2 | null;
  readonly cueSnapshotId: string;
  readonly cueIds: readonly string[];
}

export interface LessonStepPromptV2 {
  readonly stepId: string;
  readonly stepNumber: number;
  readonly stepCount: number;
  readonly taskKind: LessonTaskKindV2;
  readonly knowledgeComponentId: KnowledgeComponentIdV2 | null;
  readonly prompt: string;
  /**
   * Cardinal labels are hidden unless the issued cues include CARDINAL_MARKS (adaptive) or,
   * without an adaptive policy, while the learner indicates a direction.
   */
  readonly hideCardinalLabels: boolean;
  /**
   * Draws the horizon ring with a marker for the way the learner faces. Always on while a
   * direction is asked for, because the marker is what the learner answers with.
   */
  readonly compassRing: boolean;
  /**
   * Four lines standing on the horizon at north, east, south and west, without letters or
   * names. Shown for the Qibla once True North is found, with or without help (IMP-033).
   */
  readonly directionLines: boolean;
  readonly support: IssuedSupportV2;
  /** Everything the scene shows for this step: the issued cues and nothing else. */
  readonly overlays: readonly SkyOverlayV2[];
  /** Text cues issued for this step (for example a reviewed shape hint). */
  readonly hints: readonly string[];
}

export interface LessonProvenanceV2 {
  readonly profileId: string;
  readonly executionScope: LessonExecutionScope;
  readonly scientificValidationState: 'GEOMETRIC_RESULT_PENDING_VALIDATION';
  readonly contentReviewState: string;
  readonly learningConfiguration: {
    readonly artifactId: string;
    readonly payloadSha256: string;
    readonly approvalState: string;
    readonly mode: 'ADAPTIVE' | 'NON_ADAPTIVE';
  };
  readonly algorithmId: string;
  readonly artifactHashes: readonly string[];
  readonly notices: readonly string[];
}

export interface LessonSessionV2 {
  readonly contractVersion: LessonContractVersion;
  readonly lessonId: string;
  readonly learnerId: string;
  readonly sessionPurpose: SessionPurposeV2;
  readonly datasetId: string;
  readonly scenario: {
    readonly scenarioId: string;
    readonly label: string;
    readonly utc: string;
    readonly skyBucket?: string;
  };
  readonly observerLabel: string;
  readonly routeTitle: string;
  /** Knowledge components practised by this route's steps (for accurate completion text). */
  readonly routeSkillIds?: readonly KnowledgeComponentIdV2[];
  readonly stars: readonly SkyStarV2[];
  readonly currentStep: LessonStepPromptV2 | null;
  /**
   * One question on an earlier skill, asked before this lesson under its own night (IMP-035).
   * It is a lesson of its own: answers go to its lessonId, and it never finishes a phase.
   */
  readonly review?: LessonSessionV2;
  readonly provenance: LessonProvenanceV2;
}

/**
 * The taught walkthrough before an assessment (report storyboard figure 3-5). It uses its
 * own star handles, so nothing it shows identifies a star in a later assessment lesson.
 */
export interface CreateWalkthroughRequestV2 {
  readonly contractVersion: LessonContractVersion;
  readonly datasetId: string;
  readonly scenarioId: string;
  readonly executionScope: LessonExecutionScope;
  readonly phaseId?: string;
}

/**
 * The sky's daily turning, animated in a walkthrough frame: phase 1, and every frame where
 * a figure's place changes through the night (POLE_TURNING).
 */
export interface SkyMotionV2 {
  readonly kind:
    'GLOBE_TURNING' | 'RISING_EAST' | 'SETTING_WEST' | 'POLE_TURNING' | 'FIGURE_ACROSS';
  /** Where the turning stops (rad from the loaded sky): the figure has set. */
  readonly endTurnRadians?: number;
  /** How fast the animation turns the sky (one day takes 2 pi / this many seconds). */
  readonly radiansPerSecond: number;
}

export interface WalkthroughPredictV2 {
  readonly question: string;
  readonly choices: readonly string[];
  readonly answerIndex: number;
  readonly reveal: string;
}

export interface WalkthroughFrameV2 {
  readonly frameId: string;
  /** The focus name: Arabic script (or null) and its plain transliteration or English name. */
  readonly title: { readonly arabic: string | null; readonly text: string };
  /** UFUQ's teaching instruction for this frame. */
  readonly instruction: string;
  /** The cited card text of the focus record, when it has one. */
  readonly about: string | null;
  readonly references: readonly { readonly title: string; readonly detail: string | null }[];
  /** Set when the frame draws a modern teaching aid rather than a historical figure. */
  readonly layerNote: string | null;
  /** Stars and horizon directions the camera frames, as handles and unit ENU vectors. */
  readonly focusHandles: readonly string[];
  readonly focusEnu: readonly (readonly [number, number, number])[];
  readonly overlays: readonly SkyOverlayV2[];
  /** The compass ring on the horizon, with the Qibla marked when the place has one. */
  readonly compassRing: { readonly qiblaAzimuthRadians: number | null } | null;
  /** The sky turning, or null for a still sky. */
  readonly motion: SkyMotionV2 | null;
  /**
   * The sky turned about the pole before the frame is shown (rad, positive as time passes),
   * so a figure can be taught where it is useful: low in the east, low in the west, or at
   * its highest. Focus directions and overlays already mean the turned sky.
   */
  readonly startTurnRadians?: number;
  /** What to do or check outdoors, one sentence. */
  readonly tip?: string | null;
  /** Optional unscored predict-and-reveal prompt (orientation / helper check). */
  readonly predict?: WalkthroughPredictV2 | null;
}

export interface WalkthroughV2 {
  readonly contractVersion: LessonContractVersion;
  readonly walkthroughId: string;
  readonly datasetId: string;
  readonly phaseId?: string | null;
  readonly phaseKind?: LearningPhaseKindV2;
  /** False for orientation-only phases that complete without a scored assessment. */
  readonly hasAssessment?: boolean;
  readonly scenario: {
    readonly scenarioId: string;
    readonly label: string;
    readonly utc: string;
    readonly skyBucket?: string;
  };
  /** Prevalidated paired dark-sky scenario for in-walkthrough time/tilt comparison. */
  readonly compareScenario?: {
    readonly scenarioId: string;
    readonly label: string;
    readonly utc: string;
  } | null;
  readonly observerLabel: string;
  /** Geodetic latitude of the observer: sets the axis the sky turns around. */
  readonly observerLatitudeDegrees: number;
  readonly routeTitle: string;
  readonly stars: readonly SkyStarV2[];
  /** Faint context: every figure line of the sky culture. */
  readonly figureLines: readonly (readonly [string, string])[];
  readonly frames: readonly WalkthroughFrameV2[];
  /** Frames left out because their focus is below the horizon in this scenario. */
  readonly skippedFrameIds: readonly string[];
  readonly provenance: {
    readonly executionScope: LessonExecutionScope;
    readonly contentReviewState: string;
    readonly notices: readonly string[];
  };
}

export type StepAnswerV2 =
  | { readonly kind: 'STAR_SET_SELECTION'; readonly starHandles: readonly string[] }
  | {
      /**
       * The view centre (the circle) placed on the answer. The server turns the field of
       * view into the circle's angular radius (POINT_CIRCLE_RADIUS_SHARE of the field).
       */
      readonly kind: 'SKY_POINT';
      readonly azimuthRadians: number;
      readonly altitudeRadians: number;
      readonly fovRadians: number;
    }
  | { readonly kind: 'DIRECTION'; readonly azimuthRadians: number };

export interface SubmitAnswerRequestV2 {
  readonly contractVersion: LessonContractVersion;
  readonly answer: StepAnswerV2;
  /**
   * Optional untrusted render diagnostics. Stored apart from the attempt; it can never
   * upgrade assisted evidence to independent.
   */
  readonly clientTelemetry?: { readonly renderedCueIds: readonly string[] };
}

/**
 * Technical model trace for developers and reviewers. It is not learner feedback: raw
 * probabilities and policy reasons need BKT-003/BKT-004 approval before a learner sees them.
 */
export interface TutoringTraceV2 {
  readonly knowledgeComponentId: KnowledgeComponentIdV2;
  readonly mode: 'ADAPTIVE' | 'NON_ADAPTIVE';
  readonly responseStatus: string;
  readonly attemptKind: string;
  readonly observationDecision: string;
  readonly observationReasonCode: string;
  readonly modelDecision: 'OBSERVATION' | 'TRANSITION_ONLY' | 'NO_MODEL_UPDATE';
  readonly modelReasonCode: string;
  readonly masteryBefore: number;
  readonly masteryAfter: number;
  readonly revisionBefore: number;
  readonly revisionAfter: number;
  readonly scaffoldDecision: 'SCAFFOLD_TRANSITION' | 'SCAFFOLD_UNCHANGED' | 'SCAFFOLD_NOT_ADAPTIVE';
  readonly scaffoldFrom: ScaffoldStateV2 | null;
  readonly scaffoldTo: ScaffoldStateV2 | null;
  readonly scaffoldReasonCode: string;
  readonly masteryThresholdStatus: string;
  readonly independentConfirmationStatus: string;
  /** The server's decision: threshold met and answered correctly on a first try without help. */
  readonly mastered: boolean;
  /** The next question on this skill comes without help. */
  readonly nextWithoutHelp: boolean;
  /** The earlier skill this task builds on, when the answer also said something about it. */
  readonly prerequisite: {
    readonly knowledgeComponentId: KnowledgeComponentIdV2;
    readonly masteryBefore: number;
    readonly masteryAfter: number;
    readonly revisionBefore: number;
    readonly revisionAfter: number;
    readonly masteredBefore: boolean;
    readonly mastered: boolean;
    readonly nextWithoutHelp: boolean;
  } | null;
}

export interface StepFeedbackV2 {
  readonly contractVersion: LessonContractVersion;
  readonly lessonId: string;
  readonly stepId: string;
  readonly attempt: number;
  /**
   * CORRECT/INCORRECT for exact identity, exact set equality, or a direction graded by an
   * explicit tolerance policy. MEASURED_NO_TOLERANCE when no tolerance is approved.
   */
  readonly result: 'CORRECT' | 'INCORRECT' | 'MEASURED_NO_TOLERANCE';
  readonly feedback: string;
  /** True when this incorrect answer's overlays show the learner where the answer is. */
  readonly revealed?: boolean;
  /** Only after a correct pointing answer. Opaque handle in the current lesson. */
  readonly acceptedStarHandle?: string;
  readonly measurement: {
    readonly angularDifferenceRadians: number;
    readonly targetCueAzimuthRadians: number | null;
  } | null;
  /**
   * After a correct answer: the whole figure, guide or direction the learner has found.
   * After several misses on one step: the same, as help. When the lesson completes: the
   * route summary.
   */
  readonly overlays: readonly SkyOverlayV2[];
  readonly nextStep: LessonStepPromptV2 | null;
  readonly completed: boolean;
  readonly trace: TutoringTraceV2 | null;
}

export interface LearnerTraceResponseV2 {
  readonly contractVersion: LessonContractVersion;
  readonly learnerId: string;
  readonly identityKind: 'DEVELOPMENT_FIXTURE';
  readonly attempts: readonly (TutoringTraceV2 & {
    readonly lessonId: string;
    readonly stepId: string;
    readonly datasetId: string;
    readonly cueSnapshotId: string;
    readonly issuedCueIds: readonly string[];
    readonly clientTelemetry: { readonly renderedCueIds: readonly string[] } | null;
  })[];
}

export interface ApiErrorV2 {
  readonly contractVersion: LessonContractVersion;
  readonly error: string;
  readonly outcome?: string;
  readonly detail?: string;
  /** For STALE_MASTERY_REVISION: the same step reissued against the current state. */
  readonly reissuedStep?: LessonStepPromptV2;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string };

const SCOPES = new Set(['SCIENTIFIC_PROFILE_V1', 'REVIEW_PREVIEW', 'SYNTHETIC_TECHNICAL_FIXTURE']);
const PURPOSES = new Set(['PRE_TEST', 'LEARNING', 'POST_TEST', 'RECALL']);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const MAX_SET_SELECTION = 64;

function objectWith(value: unknown, allowed: readonly string[]): Record<string, unknown> | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return 'Body must be an object.';
  const body = value as Record<string, unknown>;
  for (const key of Object.keys(body)) if (!allowed.includes(key)) return `Unknown field ${key}.`;
  return body;
}

/** Framework-free validator for the create-lesson request (IMP-019). */
export function parseCreateLessonRequest(value: unknown): Parsed<CreateLessonRequestV2> {
  const body = objectWith(value, [
    'contractVersion',
    'datasetId',
    'scenarioId',
    'varyScenario',
    'executionScope',
    'learnerId',
    'sessionPurpose',
    'phaseId',
  ]);
  if (typeof body === 'string') return { ok: false, reason: body };
  if (body.contractVersion !== LESSON_CONTRACT_VERSION)
    return { ok: false, reason: `contractVersion must be ${LESSON_CONTRACT_VERSION}.` };
  if (typeof body.datasetId !== 'string' || !IDENTIFIER.test(body.datasetId))
    return { ok: false, reason: 'datasetId required.' };
  if (typeof body.scenarioId !== 'string' || !IDENTIFIER.test(body.scenarioId))
    return { ok: false, reason: 'scenarioId required.' };
  if (body.varyScenario !== undefined && typeof body.varyScenario !== 'boolean')
    return { ok: false, reason: 'varyScenario must be a boolean.' };
  if (!SCOPES.has(body.executionScope as string))
    return { ok: false, reason: 'Unknown executionScope.' };
  if (typeof body.learnerId !== 'string' || !IDENTIFIER.test(body.learnerId))
    return { ok: false, reason: 'learnerId required.' };
  if (!PURPOSES.has(body.sessionPurpose as string))
    return { ok: false, reason: 'sessionPurpose must be PRE_TEST, LEARNING, POST_TEST or RECALL.' };
  if (
    body.phaseId !== undefined &&
    (typeof body.phaseId !== 'string' || !IDENTIFIER.test(body.phaseId))
  )
    return { ok: false, reason: 'phaseId must be an identifier.' };
  return { ok: true, value: body as unknown as CreateLessonRequestV2 };
}

/** Framework-free validator for the create-walkthrough request (IMP-019). */
export function parseCreateWalkthroughRequest(value: unknown): Parsed<CreateWalkthroughRequestV2> {
  const body = objectWith(value, [
    'contractVersion',
    'datasetId',
    'scenarioId',
    'executionScope',
    'phaseId',
  ]);
  if (typeof body === 'string') return { ok: false, reason: body };
  if (body.contractVersion !== LESSON_CONTRACT_VERSION)
    return { ok: false, reason: `contractVersion must be ${LESSON_CONTRACT_VERSION}.` };
  if (typeof body.datasetId !== 'string' || !IDENTIFIER.test(body.datasetId))
    return { ok: false, reason: 'datasetId required.' };
  if (typeof body.scenarioId !== 'string' || !IDENTIFIER.test(body.scenarioId))
    return { ok: false, reason: 'scenarioId required.' };
  if (!SCOPES.has(body.executionScope as string))
    return { ok: false, reason: 'Unknown executionScope.' };
  if (
    body.phaseId !== undefined &&
    (typeof body.phaseId !== 'string' || !IDENTIFIER.test(body.phaseId))
  )
    return { ok: false, reason: 'phaseId must be an identifier.' };
  return { ok: true, value: body as unknown as CreateWalkthroughRequestV2 };
}

/** Framework-free validator for the night request (IMP-019). */
export function parseCreateNightRequest(value: unknown): Parsed<CreateNightRequestV2> {
  const body = objectWith(value, [
    'contractVersion',
    'datasetId',
    'executionScope',
    'placeId',
    'when',
    'phaseId',
  ]);
  if (typeof body === 'string') return { ok: false, reason: body };
  if (body.contractVersion !== LESSON_CONTRACT_VERSION)
    return { ok: false, reason: `contractVersion must be ${LESSON_CONTRACT_VERSION}.` };
  for (const key of ['datasetId', 'placeId'] as const)
    if (typeof body[key] !== 'string' || !IDENTIFIER.test(body[key]))
      return { ok: false, reason: `${key} required.` };
  if (!SCOPES.has(body.executionScope as string))
    return { ok: false, reason: 'Unknown executionScope.' };
  if (body.when !== 'LIVE' && body.when !== 'RANDOM')
    return { ok: false, reason: 'when must be LIVE or RANDOM.' };
  if (
    body.phaseId !== undefined &&
    (typeof body.phaseId !== 'string' || !IDENTIFIER.test(body.phaseId))
  )
    return { ok: false, reason: 'phaseId must be an identifier.' };
  return { ok: true, value: body as unknown as CreateNightRequestV2 };
}

function parseAnswer(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return 'answer required.';
  const answer = value as Record<string, unknown>;
  const only = (...keys: string[]) => Object.keys(answer).every((key) => keys.includes(key));
  if (answer.kind === 'STAR_SET_SELECTION') {
    if (!only('kind', 'starHandles')) return 'Unknown answer field.';
    const handles = answer.starHandles;
    if (!Array.isArray(handles) || handles.length === 0 || handles.length > MAX_SET_SELECTION)
      return `starHandles must hold 1 to ${MAX_SET_SELECTION} handles.`;
    if (!handles.every((handle) => typeof handle === 'string' && handle.length > 0))
      return 'starHandles must be non-empty strings.';
    return null;
  }
  if (answer.kind === 'SKY_POINT') {
    if (!only('kind', 'azimuthRadians', 'altitudeRadians', 'fovRadians'))
      return 'Unknown answer field.';
    const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    if (!finite(answer.azimuthRadians) || !finite(answer.altitudeRadians))
      return 'azimuthRadians and altitudeRadians must be finite numbers.';
    if (Math.abs(answer.altitudeRadians) > Math.PI / 2 + 1e-9)
      return 'altitudeRadians must be within a quarter turn.';
    if (!finite(answer.fovRadians) || answer.fovRadians <= 0 || answer.fovRadians > Math.PI * 2)
      return 'fovRadians must be a positive finite angle.';
    return null;
  }
  if (answer.kind === 'DIRECTION') {
    if (!only('kind', 'azimuthRadians')) return 'Unknown answer field.';
    if (typeof answer.azimuthRadians !== 'number' || !Number.isFinite(answer.azimuthRadians))
      return 'azimuthRadians must be a finite number.';
    return null;
  }
  return 'Unknown answer kind.';
}

/** Framework-free validator for an answer submission: raw evidence only, never correctness. */
export function parseSubmitAnswerRequest(value: unknown): Parsed<SubmitAnswerRequestV2> {
  const body = objectWith(value, ['contractVersion', 'answer', 'clientTelemetry']);
  if (typeof body === 'string') return { ok: false, reason: body };
  if (body.contractVersion !== LESSON_CONTRACT_VERSION)
    return { ok: false, reason: `contractVersion must be ${LESSON_CONTRACT_VERSION}.` };
  const answerError = parseAnswer(body.answer);
  if (answerError) return { ok: false, reason: answerError };
  if (body.clientTelemetry !== undefined) {
    const telemetry = objectWith(body.clientTelemetry, ['renderedCueIds']);
    if (typeof telemetry === 'string')
      return { ok: false, reason: `clientTelemetry: ${telemetry}` };
    const ids = telemetry.renderedCueIds;
    if (
      !Array.isArray(ids) ||
      ids.length > 16 ||
      !ids.every((id) => typeof id === 'string' && IDENTIFIER.test(id))
    )
      return { ok: false, reason: 'clientTelemetry.renderedCueIds must be up to 16 identifiers.' };
  }
  return { ok: true, value: body as unknown as SubmitAnswerRequestV2 };
}
