/**
 * TeachingSkyPolicyV1: the sky over a chosen city, now or on a random night, for teaching.
 *
 * ScientificProfileV1 covers one approved observer point and only the dates with final
 * Earth-orientation data, so it can show neither another city nor tonight's sky. This
 * policy runs the same stage-9 route (`buildRouteContext`, `executeStar`,
 * `executeDisplayStar`) with three documented simplifications:
 *
 * - UT1 is taken equal to UTC. |UT1-UTC| is kept below 0.9 s by definition of UTC, which
 *   turns the sky by at most 13.5 arcseconds;
 * - polar motion is taken as zero (below about 0.6 arcsecond);
 * - after the leap-second file expires, its last TAI-UTC is kept. One undiscovered leap
 *   second changes TT by 1 s, which moves a star by far less than 0.001 arcsecond.
 *
 * The answer circle is degrees wide and directions are accepted within 15 degrees, so
 * these errors cannot change a lesson. The policy never replaces ScientificProfileV1: it
 * is refused in the SCIENTIFIC_PROFILE_V1 scope and its results say which policy made them.
 */
import { cirsToGeometricHorizontal, icrsToCirs } from '../astrometry/astrometry-context.js';
import type { ObserverAstrometryContext } from '../astrometry/astrometry-context.js';
import { DAYSEC } from '../astrometry/constants.js';
import { earthPositionVelocity } from '../astrometry/earth-rotation.js';
import type { Vec3 } from '../astrometry/vector.js';
import type { ArtifactIdentity, ExecutionScope } from '../common/provenance.js';
import { gregorianToModifiedJulianDay } from '../time/calendar.js';
import {
  type ApprovedLeapState,
  leapStateIsWellFormed,
  parseCanonicalUtc,
  taiFromUtc,
  taiMinusUtcAtMjd,
  ttFromTai,
  ut1FromTai,
} from '../time/utc.js';
import { buildRouteContext } from './evaluate.js';

export const TEACHING_SKY_POLICY_V1 = {
  policyId: 'TEACHING_SKY_POLICY_V1',
  route: 'ScientificProfileV1 stage-9 route',
  earthRotation: 'UT1 = UTC (error below 0.9 s, 13.5 arcsec)',
  polarMotion: 'zero (error below about 0.6 arcsec)',
  /** Years the policy covers: inside epv00 (1900-2100) and the star propagation bound (2040). */
  firstYear: 2020,
  lastYear: 2035,
} as const;

const WGS84 = {
  ellipsoidId: 'WGS 84',
  equatorialRadiusMetres: 6378137,
  inverseFlattening: 298.257223563,
  source: 'WGS 84 defining parameters',
} as const;

/** A city of the teaching sky: a point and its civil time zone, nothing more precise. */
export interface TeachingPlace {
  readonly placeId: string;
  readonly latitudeDegrees: number;
  readonly longitudeDegrees: number;
}

export type TeachingSkyFailure =
  | 'UNSUPPORTED_PROFILE_DOMAIN'
  | 'INVALID_INPUT'
  | 'TIMESTAMP_SYNTAX_INVALID'
  | 'TIME_OUTSIDE_SUPPORTED_DOMAIN'
  | 'LEAP_VALIDATION_DATA_UNAVAILABLE'
  | 'SCIENTIFIC_EXECUTION_FAILURE';

export interface TeachingSkyContext {
  readonly policyId: typeof TEACHING_SKY_POLICY_V1.policyId;
  readonly utc: string;
  readonly context: ObserverAstrometryContext;
  /** Geometric altitude of the Sun's centre (rad): tells day from night. */
  readonly sunAltitudeRadians: number;
  readonly leapIdentity: ArtifactIdentity;
}

/** The observer context for a place and instant under TeachingSkyPolicyV1. */
export function teachingSkyContext(
  utc: string,
  place: TeachingPlace,
  leap: ApprovedLeapState | undefined,
  scope: ExecutionScope,
):
  | { readonly ok: true; readonly value: TeachingSkyContext }
  | { readonly ok: false; readonly outcome: TeachingSkyFailure; readonly detail: string } {
  const fail = (outcome: TeachingSkyFailure, detail: string) =>
    ({ ok: false, outcome, detail }) as const;
  if (scope === 'SCIENTIFIC_PROFILE_V1')
    return fail(
      'UNSUPPORTED_PROFILE_DOMAIN',
      'The teaching sky is not part of ScientificProfileV1.',
    );
  if (
    !Number.isFinite(place.latitudeDegrees) ||
    Math.abs(place.latitudeDegrees) > 90 ||
    !Number.isFinite(place.longitudeDegrees) ||
    Math.abs(place.longitudeDegrees) > 180
  )
    return fail('INVALID_INPUT', `${place.placeId} has no usable coordinates.`);
  const parsed = parseCanonicalUtc(utc);
  if (!parsed.ok) return fail('TIMESTAMP_SYNTAX_INVALID', parsed.detail);
  const { year, month, day, hour, minute, second } = parsed.value;
  if (
    year < TEACHING_SKY_POLICY_V1.firstYear ||
    year > TEACHING_SKY_POLICY_V1.lastYear ||
    second === 60
  )
    return fail(
      'TIME_OUTSIDE_SUPPORTED_DOMAIN',
      `The teaching sky covers ${TEACHING_SKY_POLICY_V1.firstYear} to ${TEACHING_SKY_POLICY_V1.lastYear}.`,
    );
  if (!leap || leap.availability !== 'AVAILABLE' || !leapStateIsWellFormed(leap))
    return fail('LEAP_VALIDATION_DATA_UNAVAILABLE', 'No usable leap-second file.');
  const mjd = gregorianToModifiedJulianDay(year, month, day);
  const taiMinusUtcSeconds = taiMinusUtcAtMjd(leap, mjd);
  if (taiMinusUtcSeconds === undefined)
    return fail('LEAP_VALIDATION_DATA_UNAVAILABLE', 'The leap-second file starts later.');
  const tai = taiFromUtc({
    kind: 'VALIDATED_UTC_INSTANT',
    text: utc,
    mjd,
    secondsOfDay: 3600 * hour + 60 * minute + second,
    dayLengthSeconds: DAYSEC,
    taiMinusUtcSeconds,
    leapIdentity: leap.identity,
  });
  const tt = ttFromTai(tai);
  const route = buildRouteContext(tt, ut1FromTai(tai, -taiMinusUtcSeconds), 0, 0, {
    geodeticLatitudeDegrees: place.latitudeDegrees,
    geodeticLongitudeDegrees: place.longitudeDegrees,
    referenceEllipsoid: WGS84,
    // Stars are so far away that the observer's height changes nothing visible.
    height: { kind: 'ELLIPSOIDAL', valueMetres: 0, ellipsoidId: WGS84.ellipsoidId },
  });
  if (!route.ok) return fail('SCIENTIFIC_EXECUTION_FAILURE', route.detail);
  return {
    ok: true,
    value: {
      policyId: TEACHING_SKY_POLICY_V1.policyId,
      utc,
      context: route.context,
      sunAltitudeRadians: sunAltitude(tt.part1, tt.part2, route.context),
      leapIdentity: leap.identity,
    },
  };
}

/** The Sun's direction is the reverse of the Earth's heliocentric position. */
function sunAltitude(date1: number, date2: number, context: ObserverAstrometryContext): number {
  const [x, y, z] = earthPositionVelocity(date1, date2).heliocentric[0] as Vec3;
  const ra = Math.atan2(-y, -x);
  const dec = Math.atan2(-z, Math.hypot(x, y));
  const { ri, di } = icrsToCirs(ra, dec, 0, 0, 0, 0, context);
  return cirsToGeometricHorizontal(ri, di, context).altitude;
}
