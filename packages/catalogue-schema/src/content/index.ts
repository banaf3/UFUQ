/**
 * Versioned celestial-guidance content model (IMP-011, IMP-018): SkyPattern,
 * DirectionTarget, GuidanceRelationship, LessonRoute and ScenarioPreset records, with a
 * framework-free referential-integrity and review-state validator.
 */

export type ContentLayer =
  | 'OLD_ARABIAN'
  | 'GRECO_ARABIC_SCHOLARLY'
  | 'MODERN_PEDAGOGICAL'
  | 'MODERN_ASTRONOMICAL'
  | 'HISTORICAL_CONTEXT_ONLY'
  | 'SYNTHETIC_TECHNICAL';

export type ReviewKind = 'CULTURAL' | 'ARABIC_LANGUAGE' | 'EDUCATIONAL' | 'SCIENTIFIC';

export interface SourceCitation {
  readonly sourceId: string;
  readonly locator: string;
  readonly supports: string;
}

export interface ContentReview {
  readonly state: 'APPROVED' | 'NOT_APPROVED' | 'REVIEW_REQUIRED';
  readonly scope: 'SCIENTIFIC_PROFILE_V1' | 'SYNTHETIC_TECHNICAL_FIXTURE';
  readonly requiredReviewKinds: readonly ReviewKind[];
  readonly reviewer: string | null;
  readonly decisionDate: string | null;
  readonly decisionReference: string | null;
}

export interface CulturalLabel {
  readonly languageTag: string;
  /** Native-script form, or null when no verified form exists (never invented). */
  readonly script: string | null;
  readonly transliteration: string | null;
  readonly gloss: string | null;
  readonly layer: ContentLayer;
  readonly citations: readonly SourceCitation[];
}

export interface PatternLineSegment {
  readonly fromStarId: string;
  readonly toStarId: string;
}

export interface SkyPattern {
  readonly stableId: string;
  readonly contentVersion: string;
  readonly patternKind: 'ASTERISM' | 'SINGLE_STAR';
  readonly labels: readonly CulturalLabel[];
  readonly memberStarIds: readonly string[];
  readonly membershipCitations: readonly SourceCitation[];
  readonly lineSegments: readonly PatternLineSegment[];
  /** Line figures are UFUQ teaching aids; historical figures are never imported. */
  readonly lineSegmentLayer: 'MODERN_PEDAGOGICAL' | 'SYNTHETIC_TECHNICAL' | 'NONE';
  readonly shapeHint: string;
  readonly review: ContentReview;
}

/**
 * A geodetic destination for a Qibla direction (AST-005). The coordinate is a sourced
 * candidate until a named reviewer approves it; it is never taken from a historical map,
 * table or mosque orientation.
 */
export interface QiblaDestination {
  readonly destinationId: string;
  readonly label: string;
  readonly latitudeDegrees: number;
  /** East-positive. */
  readonly longitudeDegrees: number;
  readonly datum: 'WGS84';
  /** Half the largest extent of the destination footprint (m), as the source gives it. */
  readonly footprintRadiusMetres: number;
  readonly source: SourceCitation;
  readonly crossChecks: readonly SourceCitation[];
}

export type DirectionDefinition =
  | {
      readonly kind: 'TERRESTRIAL_TRUE_NORTH';
      /** North-zero, east-positive azimuth of the target direction (rad). */
      readonly azimuthRadians: 0;
    }
  | {
      /**
       * The Qibla as the initial great-circle bearing on a sphere from the observer to the
       * destination, clockwise from True North (the report's NFR-2 spherical trigonometry;
       * the azimuth is computed per observer by the server).
       */
      readonly kind: 'QIBLA_SPHERICAL_INITIAL_BEARING';
      readonly destination: QiblaDestination;
    };

export interface DirectionTarget {
  readonly stableId: string;
  readonly contentVersion: string;
  readonly labels: readonly CulturalLabel[];
  readonly definition: DirectionDefinition;
  /**
   * Learner answer tolerance for this direction (IMP-012). Null until approved: the answer
   * is then measured, never graded. Synthetic content may carry a synthetic policy.
   */
  readonly learnerTolerance: DirectionTolerancePolicyRecord | null;
  readonly review: ContentReview;
}

export interface DirectionTolerancePolicyRecord {
  readonly policyId: string;
  /** Inclusive maximum wrapped azimuth difference (rad), in (0, pi]. */
  readonly maximumDifferenceRadians: number;
  /**
   * Who chose the value: the project owner (a recorded owner decision, still subject to
   * the record's review), a named reviewer through an approved record, or a synthetic
   * technical fixture. An agent never fills this.
   */
  readonly decidedBy: 'PROJECT_OWNER' | 'NAMED_REVIEWER' | 'SYNTHETIC_TECHNICAL';
  readonly approvalReference: string;
}

export type GuidanceSource =
  | { readonly kind: 'pattern'; readonly stableId: string }
  | { readonly kind: 'star'; readonly catalogueId: string };

export type GuidanceTarget =
  GuidanceSource | { readonly kind: 'direction'; readonly stableId: string };

export type GuidanceInstruction =
  | { readonly kind: 'GREAT_CIRCLE_ARC'; readonly fromStarId: string; readonly toStarId: string }
  | {
      readonly kind: 'POINTER_EXTENSION';
      readonly fromStarId: string;
      readonly throughStarId: string;
      readonly toStarId: string;
    }
  | {
      /**
       * One unbent great-circle ray from fromStarId straight through throughStarId, extended
       * by extensionRatio times their angular gap and clipped at the geometric horizon.
       * toStarId names the target the ray leads toward; the ray never bends to reach it.
       */
      readonly kind: 'STRAIGHT_RATIO_EXTENSION';
      readonly fromStarId: string;
      readonly throughStarId: string;
      readonly extensionRatio: number;
      readonly toStarId: string;
    }
  | {
      /**
       * Two strokes of a figure, each extended forward (from its first star through its
       * second) until they cross. One unbent ray then runs from that crossing straight through
       * throughStarId, extended by extensionRatio times the crossing-to-star gap.
       */
      readonly kind: 'CONVERGING_STROKES_EXTENSION';
      readonly strokes: readonly [
        readonly [fromStarId: string, throughStarId: string],
        readonly [fromStarId: string, throughStarId: string],
      ];
      readonly throughStarId: string;
      readonly extensionRatio: number;
      readonly toStarId: string;
    }
  | { readonly kind: 'VERTICAL_TO_HORIZON'; readonly fromStarId: string }
  /**
   * From the horizon point below the star (True North), turn along the horizon to the
   * target direction's azimuth.
   */
  | { readonly kind: 'HORIZON_TURN_FROM_NORTH'; readonly fromStarId: string };

/** Retained for the Phase 0 generic interface. */
export interface InstructionalLineOrVector {
  readonly kind: string;
  readonly payload: unknown;
}

export interface GuidanceRelationship {
  readonly stableId: string;
  readonly relationshipVersion: string;
  readonly source: { readonly kind: 'pattern'; readonly stableId: string };
  readonly target:
    | { readonly kind: 'pattern'; readonly stableId: string }
    | { readonly kind: 'direction'; readonly stableId: string };
  readonly relationshipType: 'LEADS_TO_TARGET_STAR' | 'LEADS_TO_DIRECTION';
  readonly instruction: GuidanceInstruction;
  readonly layer: ContentLayer;
  readonly explanation: string;
  readonly historicalContext: {
    readonly text: string;
    readonly layer: ContentLayer;
    readonly citations: readonly SourceCitation[];
  } | null;
  readonly citations: readonly SourceCitation[];
  readonly review: ContentReview;
}

export type LessonTaskKind =
  | 'IDENTIFY_PATTERN_MEMBER'
  | 'SELECT_ALL_PATTERN_MEMBERS'
  | 'IDENTIFY_TARGET_STAR'
  | 'INDICATE_DIRECTION';

/** Knowledge-component identifiers of TUTORING_BKT_SPEC.md (KC-01..KC-05). */
export type KnowledgeComponentRef = 'KC-01' | 'KC-02' | 'KC-03' | 'KC-04' | 'KC-05';
export const KNOWLEDGE_COMPONENT_REFS: readonly KnowledgeComponentRef[] = [
  'KC-01',
  'KC-02',
  'KC-03',
  'KC-04',
  'KC-05',
];

export interface LessonRouteStep {
  readonly stepId: string;
  readonly taskKind: LessonTaskKind;
  /**
   * The step's one primary knowledge component (one scored task, one KC). The mapping is
   * an EDU-002 decision and is reviewed with the route; null means the step is not scored
   * for any KC.
   */
  readonly knowledgeComponentId: KnowledgeComponentRef | null;
  /** Pattern tasks: the pattern to find; IDENTIFY_TARGET_STAR: the target pattern. */
  readonly patternId: string | null;
  readonly directionId: string | null;
  /** The relationship that guides the learner to this step's target (null for the first step). */
  readonly guidanceRelationshipId: string | null;
  readonly prompt: string;
  /** Optional recognition task used when only this helper is complete in the sky. */
  readonly soleHelperPrompt?: string;
  readonly successFeedback: string;
  readonly retryFeedback: string;
}

/**
 * What one walkthrough frame shows. Culture records come from the Arabic sky culture
 * artifact, which supplies their cited card text; content records come from this artifact.
 */
export type WalkthroughFocus =
  | { readonly kind: 'PATTERN'; readonly patternId: string }
  | {
      readonly kind: 'CULTURE_FIGURE';
      readonly figureId: string;
      /** Replaces the figure's name as the title, when the frame is about a part of it. */
      readonly title?: string;
    }
  | { readonly kind: 'CULTURE_STAR'; readonly hip: number }
  | { readonly kind: 'RELATIONSHIP'; readonly relationshipId: string }
  | { readonly kind: 'DIRECTION'; readonly directionId: string; readonly title?: string }
  /**
   * The sky's daily turning, animated (phase 1): the whole star globe seen from outside
   * (orthographic, ground removed), stars rising in the east or setting in the west, or
   * the stars circling the pole while al-Jady stays. Display only; no star is a target.
   */
  | {
      readonly kind: 'SKY_MOTION';
      readonly motion: 'GLOBE_TURNING' | 'RISING_EAST' | 'SETTING_WEST' | 'POLE_TURNING';
      readonly title: string;
    }
  /**
   * A figure taught where it is useful, in a still sky turned to that moment: low in the
   * east, low in the west, or at its highest. A learner who sees one still sky can then
   * recognise the direction from the figure itself, without waiting for it to move.
   */
  | {
      readonly kind: 'FIGURE_POSE';
      /** The figure drawn brightly; left out when the frame is about single stars. */
      readonly figureId?: string;
      /** The members to light up, when only part of a large figure is taught. */
      readonly highlightHips?: readonly number[];
      /** Larger or neighbouring figures drawn with ordinary lines. */
      readonly contextFigureIds?: readonly string[];
      /** The star whose height sets the pose. */
      readonly poseHip: number;
      readonly pose: 'RISING' | 'SETTING' | 'HIGHEST';
      readonly title?: string;
      /** Left out where one of the lit stars stands lower than this at that moment. */
      readonly minimumAltitudeDegrees?: number;
      /** The same figure moving from where it rises to where it sets, with its path drawn. */
      readonly turning?: boolean;
      /** The star whose path is drawn while turning (the pose star when left out). */
      readonly pathHip?: number;
      readonly guide?:
        | {
            /** Straight down from the pose star, or on through a second star below it. */
            readonly kind: 'VERTICAL_TO_HORIZON';
            readonly throughHip?: number;
          }
        | {
            readonly kind: 'RAY_TO_SOUTH_HORIZON';
            readonly fromHip: number;
            readonly throughHip: number;
            readonly extensionRatio: number;
          };
    }
  /** The turn from True North to the Qibla by arms and halves (phase 5). */
  | { readonly kind: 'QIBLA_TURN'; readonly stage: 'SIDES' | 'HALVES'; readonly title: string }
  /** The four directions from True North on the compass ring (phase 4). */
  | { readonly kind: 'FOUR_DIRECTIONS'; readonly title: string }
  /**
   * A sky-culture figure turning around the pole with al-Jady named, so the learner sees
   * the figure tilt through the night while the guide still leads to the same place.
   */
  | {
      readonly kind: 'FIGURE_TURNING';
      readonly figureId: string;
      readonly title: string;
      /** The guide drawn from the figure, which turns with it. */
      readonly relationshipId?: string;
      /** A bright member whose nightly path, rising and setting points are drawn. */
      readonly pathHip?: number;
      /** Another figure turning with it, lit and named as well. */
      readonly alsoFigureId?: string;
    };

/**
 * Placeholders a walkthrough instruction may use. The server fills them for the scenario's
 * own place and time, so no text states a value that holds only somewhere else.
 */
export const WALKTHROUGH_PLACEHOLDERS = [
  'place',
  'latitude',
  'jadyAltitude',
  'jadyPoleOffset',
  'qiblaBearing',
  'qiblaTurn',
  'qiblaWestOfNorth',
  /** The nightly path of the frame's star in one or two sentences. */
  'pathStory',
  /** Heights as a share of the way up the sky, never degrees or hand widths. */
  'jadyHeight',
  'jadyOutdoors',
  /** The Qibla by arms and halves. */
  'qiblaBetween',
  'qiblaSides',
  'qiblaHalving',
  'qiblaCheck',
  'northFromQibla',
  /** Frames posed low in the east or west: where the first two callouts are. */
  'firstSide',
  'secondSide',
  /** Where east or west is from the point below the posed star. */
  'belowPose',
  /** How high the still point of the sky is in this city. */
  'poleHeight',
  /** How stars climb in the east and sink in the west in this city. */
  'riseSlant',
  'setSlant',
] as const;

export type LearningPhaseKind = 'ORIENTATION' | 'SKILL' | 'CAPSTONE';

/**
 * A phase of the learning path (docs/LEARNING_PATH.md): what it teaches, which skills its
 * progress ring shows, which routes it may use and the scenarios it is practised in.
 */
export interface LearningPhase {
  readonly phaseId: string;
  readonly order: number;
  readonly title: string;
  readonly goal: string;
  /** ORIENTATION is completion-only (no scored BKT steps); SKILL and CAPSTONE are scored. */
  readonly phaseKind?: LearningPhaseKind;
  /**
   * The skills the phase assesses, one ring segment each, in ring order (empty for
   * ORIENTATION). They must be exactly the skills of the phase's route steps.
   */
  readonly ringSkillIds: readonly KnowledgeComponentRef[];
  /** Candidate routes, in preference order; the first eligible one is used. */
  readonly routeIds: readonly string[];
  /** Scenarios the phase is practised in, so the figure is seen in different positions. */
  readonly scenarioIds: readonly string[];
}

/** Optional unscored predict-and-reveal prompt shown inside a walkthrough frame. */
export interface WalkthroughPredictPrompt {
  readonly question: string;
  readonly choices: readonly string[];
  /** Zero-based index of the expected choice; null when determined dynamically from the sky. */
  readonly answerIndex: number | null;
  /** Dynamic answer resolver for skies where the active helper depends on date/time. */
  readonly dynamicAnswer?: 'ACTIVE_NORTHERN_HELPER';
  readonly reveal: string;
}

/**
 * One step of the taught walkthrough that precedes assessment (report storyboard figure
 * 3-5): the camera moves to the focus, its lines and names are drawn, and the frame's
 * teaching instruction is shown with the focus record's cited text. Frames whose focus
 * is below the horizon in the scenario are skipped.
 */
export interface WalkthroughFrame {
  readonly frameId: string;
  readonly focus: WalkthroughFocus;
  /** UFUQ's own teaching instruction (MODERN_PEDAGOGICAL), plain English. */
  readonly instruction: string;
  /** What to do or check outdoors, one sentence. */
  readonly tip?: string;
  /** Stars the instruction talks about, ringed and labelled with its own words. */
  readonly callouts?: readonly {
    readonly hip: number;
    readonly text: string;
    readonly tone: 'GOLD' | 'ORANGE' | 'BLUE';
  }[];
  /** Optional unscored predict-and-reveal activity (e.g. Phase 1 orientation). */
  readonly predict?: WalkthroughPredictPrompt;
}

export interface LessonRoute {
  readonly stableId: string;
  readonly routeVersion: string;
  readonly title: string;
  /** Lower number is preferred when several routes are eligible (data, not code). */
  readonly selectionPriority: number;
  readonly requiredStarIds: readonly string[];
  /** The taught walkthrough shown before the assessment steps. */
  readonly walkthrough: readonly WalkthroughFrame[];
  readonly steps: readonly LessonRouteStep[];
  readonly allowedAlternativeRouteIds: readonly string[];
  readonly review: ContentReview;
}

export interface ScenarioPreset {
  readonly scenarioId: string;
  readonly label: string;
  /** Canonical V1 UTC text; local-time labels are presentation only. */
  readonly utc: string;
  readonly observerPresetId: string;
  readonly purpose: string;
  /** Descriptive LST/tilt bucket for sky-variety tracking (never a separate BKT skill). */
  readonly skyBucket?: string;
  /** Optional prevalidated dark-sky companion preset for in-walkthrough time comparison. */
  readonly compareScenarioId?: string;
  readonly review: ContentReview;
}

export interface LessonContentPayload {
  readonly contentVersion: string;
  readonly contentScope: 'SCIENTIFIC_PROFILE_V1' | 'SYNTHETIC_TECHNICAL_FIXTURE';
  readonly starArtifact: { readonly artifactId: string; readonly payloadSha256: string };
  readonly patterns: readonly SkyPattern[];
  readonly directions: readonly DirectionTarget[];
  readonly relationships: readonly GuidanceRelationship[];
  readonly routes: readonly LessonRoute[];
  readonly scenarios: readonly ScenarioPreset[];
  /** The phases of the learning path, in order (empty for content without one). */
  readonly learningPath: readonly LearningPhase[];
  /** Short learner-facing names of the skills on the phase rings ("Find al-Jady"). */
  readonly skillLabels?: Readonly<Partial<Record<KnowledgeComponentRef, string>>>;
}

/** Labels that must never be attached to the Cassiopeia-region helper (2D.1C guards). */
const FORBIDDEN_CASSIOPEIA_LABELS = ['Kursī al-Jawzāʾ', 'Kursi al-Jawza'];

/**
 * Validates referential integrity, ordering, layer guards and review scopes. Returns a
 * list of violations; an empty list means the content is structurally valid. Structural
 * validity is not cultural, Arabic, educational or scientific approval.
 */
/** Every catalogue star an instruction draws from or leads to, in drawing order. */
export function instructionStarIds(instruction: GuidanceInstruction): string[] {
  switch (instruction.kind) {
    case 'GREAT_CIRCLE_ARC':
      return [instruction.fromStarId, instruction.toStarId];
    case 'POINTER_EXTENSION':
    case 'STRAIGHT_RATIO_EXTENSION':
      return [instruction.fromStarId, instruction.throughStarId, instruction.toStarId];
    case 'CONVERGING_STROKES_EXTENSION':
      return [...instruction.strokes.flat(), instruction.throughStarId, instruction.toStarId];
    default:
      return [instruction.fromStarId];
  }
}

export function validateLessonContent(
  content: LessonContentPayload,
  availableStarIds: ReadonlySet<string>,
  /**
   * The sky culture's figure ids and named-star HIP numbers, for walkthrough frames; null
   * when no culture is available here (frames that use it are then skipped at runtime).
   */
  culture: {
    readonly figureIds: ReadonlySet<string>;
    readonly starHips: ReadonlySet<number>;
  } | null = { figureIds: new Set(), starHips: new Set() },
): string[] {
  const errors: string[] = [];
  const unique = (ids: readonly string[], label: string) => {
    if (new Set(ids).size !== ids.length) errors.push(`Duplicate ${label} identifiers.`);
  };
  unique(
    content.patterns.map((p) => p.stableId),
    'pattern',
  );
  unique(
    content.directions.map((d) => d.stableId),
    'direction',
  );
  unique(
    content.relationships.map((r) => r.stableId),
    'relationship',
  );
  unique(
    content.routes.map((r) => r.stableId),
    'route',
  );
  unique(
    content.scenarios.map((s) => s.scenarioId),
    'scenario',
  );
  const patterns = new Map(content.patterns.map((p) => [p.stableId, p]));
  const directions = new Set(content.directions.map((d) => d.stableId));
  const relationships = new Map(content.relationships.map((r) => [r.stableId, r]));
  const routes = new Set(content.routes.map((r) => r.stableId));
  const reviews = [
    ...content.patterns.map((p) => p.review),
    ...content.directions.map((d) => d.review),
    ...content.relationships.map((r) => r.review),
    ...content.routes.map((r) => r.review),
    ...content.scenarios.map((s) => s.review),
  ];
  for (const review of reviews) {
    if (review.scope !== content.contentScope)
      errors.push('A record review scope differs from the content scope.');
    if (
      review.state === 'APPROVED' &&
      (!review.reviewer || !review.decisionDate || !review.decisionReference)
    ) {
      errors.push('An APPROVED record lacks a named reviewer, date or decision reference.');
    }
  }
  const synthetic = content.contentScope === 'SYNTHETIC_TECHNICAL_FIXTURE';
  const layerAllowed = (layer: ContentLayer) =>
    synthetic ? layer === 'SYNTHETIC_TECHNICAL' : layer !== 'SYNTHETIC_TECHNICAL';

  for (const pattern of content.patterns) {
    if (pattern.memberStarIds.length === 0) errors.push(`${pattern.stableId} has no members.`);
    if (pattern.patternKind === 'SINGLE_STAR' && pattern.memberStarIds.length !== 1) {
      errors.push(
        `${pattern.stableId} is SINGLE_STAR but has ${pattern.memberStarIds.length} members.`,
      );
    }
    for (const starId of pattern.memberStarIds) {
      if (!availableStarIds.has(starId))
        errors.push(`${pattern.stableId} member ${starId} has no star row.`);
    }
    const members = new Set(pattern.memberStarIds);
    for (const segment of pattern.lineSegments) {
      if (!members.has(segment.fromStarId) || !members.has(segment.toStarId)) {
        errors.push(`${pattern.stableId} line segment uses a non-member star.`);
      }
    }
    if (pattern.lineSegments.length > 0 && pattern.lineSegmentLayer === 'NONE') {
      errors.push(`${pattern.stableId} has line segments without a declared layer.`);
    }
    for (const label of pattern.labels) {
      if (!layerAllowed(label.layer))
        errors.push(`${pattern.stableId} label layer ${label.layer} not allowed here.`);
      if (
        label.transliteration !== null &&
        FORBIDDEN_CASSIOPEIA_LABELS.includes(label.transliteration)
      ) {
        errors.push(
          `${pattern.stableId}: ${label.transliteration} is not Cassiopeia evidence (negative guard).`,
        );
      }
      if (label.transliteration === 'Dhāt al-Kursī' && label.layer === 'OLD_ARABIAN') {
        errors.push(
          `${pattern.stableId}: Dhāt al-Kursī is GRECO_ARABIC_SCHOLARLY, never OLD_ARABIAN.`,
        );
      }
      if (
        label.layer !== 'MODERN_PEDAGOGICAL' &&
        label.layer !== 'SYNTHETIC_TECHNICAL' &&
        label.citations.length === 0
      ) {
        errors.push(`${pattern.stableId}: ${label.layer} label lacks a citation.`);
      }
    }
    if (!synthetic && pattern.membershipCitations.length === 0) {
      errors.push(`${pattern.stableId} membership lacks a citation.`);
    }
  }

  for (const relationship of content.relationships) {
    const source = patterns.get(relationship.source.stableId);
    if (!source) errors.push(`${relationship.stableId} source pattern is missing.`);
    if (relationship.target.kind === 'pattern' && !patterns.has(relationship.target.stableId)) {
      errors.push(`${relationship.stableId} target pattern is missing.`);
    }
    if (relationship.target.kind === 'direction' && !directions.has(relationship.target.stableId)) {
      errors.push(`${relationship.stableId} target direction is missing.`);
    }
    const instruction = relationship.instruction;
    const starIds = instructionStarIds(instruction);
    if (
      instruction.kind === 'STRAIGHT_RATIO_EXTENSION' ||
      instruction.kind === 'CONVERGING_STROKES_EXTENSION'
    ) {
      if (
        !Number.isFinite(instruction.extensionRatio) ||
        instruction.extensionRatio <= 0 ||
        instruction.extensionRatio > 10
      ) {
        errors.push(`${relationship.stableId} extensionRatio must be in (0, 10].`);
      }
    }
    if (
      instruction.kind === 'CONVERGING_STROKES_EXTENSION' &&
      new Set(instruction.strokes.flat()).size !== 4
    ) {
      errors.push(`${relationship.stableId} strokes need four different stars.`);
    }
    if (
      instruction.kind === 'HORIZON_TURN_FROM_NORTH' &&
      relationship.target.kind !== 'direction'
    ) {
      errors.push(`${relationship.stableId} turns along the horizon but has no direction target.`);
    }
    for (const starId of starIds) {
      if (!availableStarIds.has(starId))
        errors.push(`${relationship.stableId} instruction star ${starId} has no row.`);
    }
    if (!layerAllowed(relationship.layer))
      errors.push(`${relationship.stableId} layer not allowed here.`);
  }

  const orientationRouteIds = new Set(
    content.learningPath
      .filter((phase) => phase.phaseKind === 'ORIENTATION')
      .flatMap((phase) => phase.routeIds),
  );
  for (const route of content.routes) {
    if (route.steps.length === 0 && !orientationRouteIds.has(route.stableId))
      errors.push(`${route.stableId} has no steps.`);
    unique(
      route.steps.map((s) => s.stepId),
      `${route.stableId} step`,
    );
    const required = new Set(route.requiredStarIds);
    for (const starId of route.requiredStarIds) {
      if (!availableStarIds.has(starId))
        errors.push(`${route.stableId} required star ${starId} has no row.`);
    }
    const knowledgeComponents = route.steps
      .map((step) => step.knowledgeComponentId)
      .filter((id): id is KnowledgeComponentRef => id !== null);
    if (new Set(knowledgeComponents).size !== knowledgeComponents.length) {
      errors.push(`${route.stableId} credits one knowledge component in two steps.`);
    }
    for (const step of route.steps) {
      if (
        step.soleHelperPrompt !== undefined &&
        (step.taskKind !== 'IDENTIFY_PATTERN_MEMBER' ||
          typeof step.soleHelperPrompt !== 'string' ||
          !step.soleHelperPrompt.trim())
      ) {
        errors.push(
          `${route.stableId}/${step.stepId} needs a pattern-member task and a nonempty sole-helper prompt.`,
        );
      }
      if (
        step.knowledgeComponentId !== null &&
        !KNOWLEDGE_COMPONENT_REFS.includes(step.knowledgeComponentId)
      ) {
        errors.push(`${route.stableId}/${step.stepId} names an unknown knowledge component.`);
      }
      if (step.taskKind === 'INDICATE_DIRECTION') {
        if (step.directionId === null || !directions.has(step.directionId)) {
          errors.push(`${route.stableId}/${step.stepId} needs a known direction.`);
        }
      } else {
        const pattern = step.patternId === null ? undefined : patterns.get(step.patternId);
        if (!pattern) errors.push(`${route.stableId}/${step.stepId} needs a known pattern.`);
        for (const starId of pattern?.memberStarIds ?? []) {
          if (!required.has(starId))
            errors.push(`${route.stableId} must require step star ${starId}.`);
        }
      }
      if (step.guidanceRelationshipId !== null) {
        const relationship = relationships.get(step.guidanceRelationshipId);
        if (!relationship) errors.push(`${route.stableId}/${step.stepId} relationship is missing.`);
      }
    }
    unique(
      route.walkthrough.map((frame) => frame.frameId),
      `${route.stableId} walkthrough frame`,
    );
    for (const frame of route.walkthrough) {
      const focus = frame.focus;
      const label = `${route.stableId}/${frame.frameId}`;
      if (focus.kind === 'PATTERN' && !patterns.has(focus.patternId))
        errors.push(`${label} names an unknown pattern.`);
      if (focus.kind === 'RELATIONSHIP' && !relationships.has(focus.relationshipId))
        errors.push(`${label} names an unknown relationship.`);
      if (focus.kind === 'DIRECTION' && !directions.has(focus.directionId))
        errors.push(`${label} names an unknown direction.`);
      if (
        (focus.kind === 'CULTURE_FIGURE' ||
          focus.kind === 'FIGURE_TURNING' ||
          focus.kind === 'FIGURE_POSE') &&
        focus.figureId !== undefined &&
        culture &&
        !culture.figureIds.has(focus.figureId)
      )
        errors.push(`${label} names a figure missing from the sky culture.`);
      if (focus.kind === 'FIGURE_POSE' && !(Number.isInteger(focus.poseHip) && focus.poseHip > 0))
        errors.push(`${label} poseHip must be a Hipparcos number.`);
      if (
        focus.kind === 'FIGURE_POSE' &&
        focus.guide?.kind === 'RAY_TO_SOUTH_HORIZON' &&
        (focus.guide.fromHip === focus.guide.throughHip ||
          !(focus.guide.extensionRatio > 0 && focus.guide.extensionRatio <= 10))
      )
        errors.push(`${label} needs two different stars and an extensionRatio in (0, 10].`);
      if (
        (focus.kind === 'FIGURE_TURNING' || focus.kind === 'FIGURE_POSE') &&
        focus.pathHip !== undefined &&
        !(Number.isInteger(focus.pathHip) && focus.pathHip > 0)
      )
        errors.push(`${label} pathHip must be a Hipparcos number.`);
      if (focus.kind === 'CULTURE_STAR' && culture && !culture.starHips.has(focus.hip))
        errors.push(`${label} names a star missing from the sky culture.`);
      if (frame.instruction.trim().length === 0) errors.push(`${label} has no instruction.`);
      if (frame.predict !== undefined) {
        if (
          frame.predict.question.trim().length === 0 ||
          frame.predict.reveal.trim().length === 0
        ) {
          errors.push(`${label} predict prompt needs a non-empty question and reveal.`);
        }
        if (frame.predict.choices.length < 2) {
          errors.push(`${label} predict prompt needs at least two choices.`);
        }
        if (
          frame.predict.answerIndex !== null &&
          (!Number.isInteger(frame.predict.answerIndex) ||
            frame.predict.answerIndex < 0 ||
            frame.predict.answerIndex >= frame.predict.choices.length)
        ) {
          errors.push(`${label} predict answerIndex is out of range.`);
        }
      }
      for (const figureId of [
        ...(focus.kind === 'FIGURE_POSE' ? (focus.contextFigureIds ?? []) : []),
        ...(focus.kind === 'FIGURE_TURNING' && focus.alsoFigureId ? [focus.alsoFigureId] : []),
      ])
        if (culture && !culture.figureIds.has(figureId))
          errors.push(`${label} names a figure missing from the sky culture.`);
      for (const callout of frame.callouts ?? [])
        if (!(Number.isInteger(callout.hip) && callout.hip > 0) || !callout.text.trim())
          errors.push(`${label} has a callout without a star or words.`);
      for (const match of `${frame.instruction} ${frame.tip ?? ''}`.matchAll(/\{(\w+)\}/g)) {
        if (!(WALKTHROUGH_PLACEHOLDERS as readonly string[]).includes(match[1] as string))
          errors.push(`${label} uses an unknown placeholder {${match[1]}}.`);
      }
    }
    for (const alternative of route.allowedAlternativeRouteIds) {
      if (!routes.has(alternative) || alternative === route.stableId) {
        errors.push(`${route.stableId} alternative ${alternative} is not another known route.`);
      }
    }
  }

  for (const direction of content.directions) {
    const definition = direction.definition;
    if (definition.kind === 'QIBLA_SPHERICAL_INITIAL_BEARING') {
      const destination = definition.destination;
      if (
        !Number.isFinite(destination.latitudeDegrees) ||
        Math.abs(destination.latitudeDegrees) > 90 ||
        !Number.isFinite(destination.longitudeDegrees) ||
        destination.longitudeDegrees <= -180 ||
        destination.longitudeDegrees > 180
      ) {
        errors.push(`${direction.stableId} destination coordinate is out of range.`);
      }
      if (!(destination.footprintRadiusMetres > 0))
        errors.push(`${direction.stableId} destination footprint must be positive.`);
      if (!destination.source.sourceId || !destination.source.locator)
        errors.push(`${direction.stableId} destination coordinate is uncited (AST-005).`);
    }
    const tolerance = direction.learnerTolerance;
    if (tolerance === null) continue;
    if (
      !Number.isFinite(tolerance.maximumDifferenceRadians) ||
      tolerance.maximumDifferenceRadians <= 0 ||
      tolerance.maximumDifferenceRadians > Math.PI
    ) {
      errors.push(`${direction.stableId} learner tolerance must be in (0, pi] radians.`);
    }
    if (!tolerance.policyId || !tolerance.approvalReference) {
      errors.push(
        `${direction.stableId} learner tolerance lacks an identifier or approval reference.`,
      );
    }
    if (synthetic !== (tolerance.decidedBy === 'SYNTHETIC_TECHNICAL')) {
      errors.push(`${direction.stableId} tolerance decision kind does not match the scope.`);
    }
    if (
      !synthetic &&
      tolerance.decidedBy === 'NAMED_REVIEWER' &&
      direction.review.state !== 'APPROVED'
    ) {
      errors.push(
        `${direction.stableId} carries a reviewer tolerance without approved review (IMP-012).`,
      );
    }
  }

  const scenarioIds = new Set(content.scenarios.map((s) => s.scenarioId));
  unique(
    content.learningPath.map((p) => p.phaseId),
    'learning phase',
  );
  content.learningPath.forEach((phase, index) => {
    unique(phase.scenarioIds, `${phase.phaseId} practice scenario`);
    if (phase.order !== index + 1)
      errors.push(`${phase.phaseId} is out of order (expected ${index + 1}).`);
    if (phase.routeIds.length === 0) errors.push(`${phase.phaseId} has no route.`);
    if (phase.scenarioIds.length === 0) errors.push(`${phase.phaseId} has no scenario.`);
    if (phase.phaseKind !== 'ORIENTATION' && phase.ringSkillIds.length === 0)
      errors.push(`${phase.phaseId} has no ring skill.`);
    if (phase.phaseKind === 'ORIENTATION' && phase.ringSkillIds.length > 0)
      errors.push(`${phase.phaseId} is ORIENTATION and must not carry scored ring skills.`);
    for (const id of phase.routeIds)
      if (!routes.has(id)) errors.push(`${phase.phaseId} names an unknown route ${id}.`);
    for (const id of phase.scenarioIds)
      if (!scenarioIds.has(id)) errors.push(`${phase.phaseId} names an unknown scenario ${id}.`);
    for (const id of phase.ringSkillIds) {
      if (!KNOWLEDGE_COMPONENT_REFS.includes(id))
        errors.push(`${phase.phaseId} names an unknown skill ${id}.`);
      if (!content.skillLabels?.[id]?.trim())
        errors.push(`${phase.phaseId} ring skill ${id} has no skillLabels entry.`);
    }
    unique(phase.ringSkillIds, `${phase.phaseId} ring skill`);
    // The ring shows exactly the skills the phase assesses: one segment per skill.
    const assessed = new Set(
      content.routes
        .filter((route) => phase.routeIds.includes(route.stableId))
        .flatMap((route) => route.steps.map((step) => step.knowledgeComponentId))
        .filter((id): id is KnowledgeComponentRef => id !== null),
    );
    const ring = new Set<string>(phase.ringSkillIds);
    if (assessed.size !== ring.size || [...assessed].some((id) => !ring.has(id)))
      errors.push(
        `${phase.phaseId} ring skills [${[...ring].join(', ')}] differ from the skills its routes assess [${[...assessed].join(', ')}].`,
      );
  });

  for (const scenario of content.scenarios) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(scenario.utc)) {
      errors.push(`${scenario.scenarioId} UTC text is not canonical.`);
    }
    if (
      scenario.compareScenarioId !== undefined &&
      (!scenarioIds.has(scenario.compareScenarioId) ||
        scenario.compareScenarioId === scenario.scenarioId)
    ) {
      errors.push(
        `${scenario.scenarioId} compareScenarioId ${scenario.compareScenarioId} is not another known scenario.`,
      );
    }
  }
  return errors;
}
