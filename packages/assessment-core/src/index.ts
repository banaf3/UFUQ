/**
 * Pure assessment scoring (Phase 2 vertical slice, extended in Phase 3).
 *
 * - Star identification is exact set membership (select-every-member tasks).
 * - Pointing the view circle at a pattern or star is scored by the circle's angular radius.
 * - "Select every member" answers are exact set equality, with diagnostics only.
 * - Direction answers are measured as a wrapped circular difference (ADR-003: "angular
 *   answers use robust vector separation or wrapped circular distance"). No learner
 *   tolerance is approved (IMP-012), so the result is MEASURED_NO_TOLERANCE and never a
 *   correct/incorrect classification. A tolerance policy, when approved, is a separate
 *   versioned input.
 */

export type StarSelectionScore =
  | { readonly result: 'CORRECT'; readonly selectedStarId: string }
  | { readonly result: 'INCORRECT'; readonly selectedStarId: string | null };

/** Exact identity scoring; an unknown handle (null) is incorrect. */
export function scoreStarSelection(
  selectedStarId: string | null,
  acceptedStarIds: ReadonlySet<string>,
): StarSelectionScore {
  if (selectedStarId !== null && acceptedStarIds.has(selectedStarId)) {
    return { result: 'CORRECT', selectedStarId };
  }
  return { result: 'INCORRECT', selectedStarId };
}

export type PointedLocationScore =
  | {
      readonly result: 'CORRECT';
      readonly nearestStarId: string;
      readonly separationRadians: number;
    }
  | {
      readonly result: 'INCORRECT';
      /** The nearest accepted star, or null when no accepted star has a direction. */
      readonly nearestStarId: string | null;
      readonly separationRadians: number | null;
    };

type Direction = readonly [number, number, number];
const dot = (a: Direction, b: Direction) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Direction, b: Direction): Direction => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Angle from a direction to the nearest point of the short great-circle arc between two others. */
export function separationFromArc(point: Direction, from: Direction, to: Direction): number {
  const angle = (a: Direction, b: Direction) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
  const ends = Math.min(angle(point, from), angle(point, to));
  const normal = cross(from, to);
  const size = Math.hypot(...normal);
  // The nearest point of the whole circle lies on the arc only between its two ends.
  const between = dot(cross(normal, from), point) > 0 && dot(cross(to, normal), point) > 0;
  if (size < 1e-12 || !between) return ends;
  return Math.abs(Math.asin(Math.max(-1, Math.min(1, dot(point, normal) / size))));
}

/**
 * "Put the circle on it": the learner navigates the sky and places the view centre. The
 * answer is correct when the pointed direction is within the circle's angular radius of
 * the nearest accepted star. The radius is the circle the learner sees (the server derives
 * it from the reported field of view), so zooming in asks for more precision.
 *
 * A figure is found on its lines as well as on its stars: with `lines`, the circle may
 * also touch any of those great-circle segments.
 *
 * Directions are unit east-north-up vectors. A non-finite or non-unit answer is incorrect.
 */
export function scorePointedLocation(
  pointed: readonly [number, number, number],
  accepted: ReadonlyMap<string, readonly [number, number, number]>,
  toleranceRadians: number,
  lines: readonly (readonly [Direction, Direction])[] = [],
): PointedLocationScore {
  if (!Number.isFinite(toleranceRadians) || toleranceRadians < 0 || toleranceRadians > Math.PI)
    throw new RangeError('A pointing tolerance must be finite and in [0, pi] radians.');
  let nearestStarId: string | null = null;
  let separationRadians: number | null = null;
  if (pointed.every(Number.isFinite)) {
    for (const [starId, direction] of accepted) {
      const cosine = Math.min(
        1,
        Math.max(
          -1,
          pointed[0] * direction[0] + pointed[1] * direction[1] + pointed[2] * direction[2],
        ),
      );
      const angle = Math.acos(cosine);
      if (separationRadians === null || angle < separationRadians) {
        separationRadians = angle;
        nearestStarId = starId;
      }
    }
  }
  if (separationRadians !== null)
    for (const [from, to] of lines)
      separationRadians = Math.min(separationRadians, separationFromArc(pointed, from, to));
  if (nearestStarId !== null && separationRadians !== null && separationRadians <= toleranceRadians)
    return { result: 'CORRECT', nearestStarId, separationRadians };
  return { result: 'INCORRECT', nearestStarId, separationRadians };
}

export type StarSetScore =
  | { readonly result: 'CORRECT'; readonly selectedCount: number }
  | {
      readonly result: 'INCORRECT';
      readonly selectedCount: number;
      /** Diagnostics only: no partial-credit policy is approved (IMP-012). */
      readonly missingCount: number;
      readonly extraCount: number;
      readonly invalidSelection: boolean;
    };

/**
 * Exact set scoring for "select every member of the pattern": the answer is correct only
 * when the selection equals the approved membership. Unknown handles (null) or repeated
 * selections make the selection invalid, never partially correct.
 */
export function scoreStarSetSelection(
  selectedStarIds: readonly (string | null)[],
  acceptedStarIds: ReadonlySet<string>,
): StarSetScore {
  const known = selectedStarIds.filter((id): id is string => id !== null);
  const unique = new Set(known);
  const invalidSelection = known.length !== selectedStarIds.length || unique.size !== known.length;
  const missingCount = [...acceptedStarIds].filter((id) => !unique.has(id)).length;
  const extraCount = [...unique].filter((id) => !acceptedStarIds.has(id)).length;
  if (!invalidSelection && missingCount === 0 && extraCount === 0 && unique.size > 0) {
    return { result: 'CORRECT', selectedCount: unique.size };
  }
  return {
    result: 'INCORRECT',
    selectedCount: selectedStarIds.length,
    missingCount,
    extraCount,
    invalidSelection,
  };
}

const TWO_PI = 2 * Math.PI;

/** Smallest absolute angle between two azimuths (rad), in [0, pi]. */
export function wrappedAzimuthDifference(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new RangeError('Azimuths must be finite.');
  let d = (a - b) % TWO_PI;
  if (d < 0) d += TWO_PI;
  return d > Math.PI ? TWO_PI - d : d;
}

export interface DirectionTolerancePolicy {
  readonly policyId: string;
  readonly maximumDifferenceRadians: number;
  readonly approvalReference: string;
}

export type DirectionMeasurement =
  | {
      readonly result: 'MEASURED_NO_TOLERANCE';
      readonly angularDifferenceRadians: number;
    }
  | {
      readonly result: 'WITHIN_APPROVED_TOLERANCE' | 'OUTSIDE_APPROVED_TOLERANCE';
      readonly angularDifferenceRadians: number;
      readonly policyId: string;
    };

/**
 * Measures a direction answer against a target azimuth. Without an approved policy the
 * measurement carries no classification.
 */
export function measureDirectionAnswer(
  answerAzimuthRadians: number,
  targetAzimuthRadians: number,
  policy: DirectionTolerancePolicy | null,
): DirectionMeasurement {
  const angularDifferenceRadians = wrappedAzimuthDifference(
    answerAzimuthRadians,
    targetAzimuthRadians,
  );
  if (policy === null) return { result: 'MEASURED_NO_TOLERANCE', angularDifferenceRadians };
  if (
    !Number.isFinite(policy.maximumDifferenceRadians) ||
    policy.maximumDifferenceRadians < 0 ||
    policy.maximumDifferenceRadians > Math.PI
  ) {
    throw new RangeError('A direction tolerance must be finite and in [0, pi] radians.');
  }
  return {
    result:
      angularDifferenceRadians <= policy.maximumDifferenceRadians
        ? 'WITHIN_APPROVED_TOLERANCE'
        : 'OUTSIDE_APPROVED_TOLERANCE',
    angularDifferenceRadians,
    policyId: policy.policyId,
  };
}

/** The scored outcome an assessment hands to the learner model, before any policy. */
export type ScoredOutcome = 'CORRECT' | 'INCORRECT' | 'UNCLASSIFIED';

/**
 * Binary evidence exists only for exact identity/set scores and for direction answers
 * classified against an explicit tolerance policy; a bare measurement is UNCLASSIFIED.
 */
export function scoredOutcomeOf(
  score: StarSelectionScore | StarSetScore | PointedLocationScore | DirectionMeasurement,
): ScoredOutcome {
  switch (score.result) {
    case 'CORRECT':
    case 'WITHIN_APPROVED_TOLERANCE':
      return 'CORRECT';
    case 'INCORRECT':
    case 'OUTSIDE_APPROVED_TOLERANCE':
      return 'INCORRECT';
    case 'MEASURED_NO_TOLERANCE':
      return 'UNCLASSIFIED';
  }
}
