/**
 * The nights UFUQ teaches with (IMP-029, owner request 2026-12-27): a city's sky at this
 * moment, or a random dark night there. A night has an identifier that states the place and
 * the instant, so walkthroughs, lessons and stored attempts can name it like a scenario.
 */
import { randomInt } from 'node:crypto';

import {
  type ExecutionScope,
  executeDisplayStar,
  executeStar,
  type GeometricHorizontalDirection,
  type DisplayStarResult,
  TEACHING_SKY_POLICY_V1,
  teachingSkyContext,
} from '@ufuq/astronomy-core';
import type {
  LessonContentPayload,
  LessonRoute,
  TeachingPlaceRecord,
} from '@ufuq/catalogue-schema';

import type { LoadedDataset } from '../data/artifacts.js';

const DEG = Math.PI / 180;
/** Every star of a helper stands at least this high, clear of roofs and haze. */
export const COMFORTABLE_HELPER_ALTITUDE = 8 * DEG;
/** The Sun this far down leaves a dark sky (nautical twilight ends at -12 degrees). */
const DARK_SUN_ALTITUDE = -12 * DEG;
const DAY_SUN_ALTITUDE = -4 * DEG;

export interface TeachingNight {
  readonly nightId: string;
  readonly place: TeachingPlaceRecord;
  readonly utc: string;
}

const compact = (utc: string) => utc.replace(/[-:]/g, '');
export const nightIdOf = (placeId: string, utc: string) => `sky.${placeId}.${compact(utc)}`;
export const isNightId = (id: string) => id.startsWith('sky.');

/** The night an identifier names, or null when it names none of the dataset's places. */
export function parseNightId(
  id: string,
  places: readonly TeachingPlaceRecord[] | undefined,
): TeachingNight | null {
  const match = /^sky\.([a-z][a-z-]*)\.(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(id);
  if (!match) return null;
  const place = places?.find((p) => p.placeId === match[1]);
  if (!place) return null;
  const [, , year, month, day, hour, minute, second] = match;
  return { nightId: id, place, utc: `${year}-${month}-${day}T${hour}:${minute}:${second}Z` };
}

export const canonicalUtc = (time: number) =>
  `${new Date(Math.floor(time / 1000) * 1000).toISOString().slice(0, 19)}Z`;

const format = (place: TeachingPlaceRecord, time: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: place.timeZone, ...options }).format(time);

/** "Sunday 27 December 2026 at 21:40", in the place's own time. */
export function localLabel(place: TeachingPlaceRecord, utc: string): string {
  const time = Date.parse(utc);
  const date = format(place, time, { day: 'numeric', month: 'long', year: 'numeric' });
  const clock = format(place, time, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${date}, ${clock}`;
}

function contextOf(
  data: LoadedDataset,
  scope: ExecutionScope,
  place: TeachingPlaceRecord,
  utc: string,
) {
  return teachingSkyContext(utc, place, data.leap.value, scope);
}

/** The whole teaching sky of a night: route stars and the display-only background. */
export function evaluateNight(
  data: LoadedDataset,
  scope: ExecutionScope,
  night: TeachingNight,
):
  | {
      readonly ok: true;
      readonly directions: Map<string, GeometricHorizontalDirection>;
      readonly display: DisplayStarResult[];
      readonly omittedStarCount: number;
      readonly artifactHashes: readonly string[];
    }
  | { readonly ok: false; readonly outcome: string; readonly detail: string } {
  const sky = contextOf(data, scope, night.place, night.utc);
  if (!sky.ok) return sky;
  const field = data.skyField.value;
  if (!data.stars.value || !field)
    return { ok: false, outcome: 'REQUIRED_ARTIFACT_UNAVAILABLE', detail: 'No star catalogue.' };
  const directions = new Map<string, GeometricHorizontalDirection>();
  for (const star of data.stars.value.values()) {
    const result = executeStar(star, sky.value.context);
    if (result.kind === 'DIRECTION') directions.set(star.starId, result.direction);
  }
  const display: DisplayStarResult[] = [];
  let omittedStarCount = 0;
  const routeHip = new Set([...data.routeStarByHip.keys()].map((hip) => `hip-${hip}`));
  for (const star of field.stars) {
    if (routeHip.has(star.starId)) continue;
    const result = executeDisplayStar(star, field.epoch, sky.value.context);
    if (result) display.push(result);
    else omittedStarCount += 1;
  }
  return {
    ok: true,
    directions,
    display,
    omittedStarCount,
    artifactHashes: [
      TEACHING_SKY_POLICY_V1.policyId,
      sky.value.leapIdentity.payloadSha256,
      data.stars.payloadSha256 ?? '',
      field.identity.payloadSha256,
    ],
  };
}

/** The stars of the helper a route starts from (none for a phase that needs only al-Jady). */
export function helperStarIds(
  content: LessonContentPayload,
  route: LessonRoute,
): readonly string[] {
  const first = route.steps.find((step) => step.taskKind === 'IDENTIFY_PATTERN_MEMBER');
  return content.patterns.find((p) => p.stableId === first?.patternId)?.memberStarIds ?? [];
}

export interface PlannedNight {
  readonly night: TeachingNight;
  readonly light: 'NIGHT' | 'TWILIGHT' | 'DAY';
  readonly ready: boolean;
  /** For a live sky that is not ready: when its helper is next well up in a dark sky. */
  readonly nextTime: number | null;
}

/** Chooses the live or random night for the routes a phase may use. */
export class NightPlanner {
  constructor(
    private readonly data: LoadedDataset,
    private readonly content: LessonContentPayload,
    private readonly scope: ExecutionScope,
    private readonly place: TeachingPlaceRecord,
    private readonly routes: readonly LessonRoute[],
  ) {}

  private look(time: number, helpers: readonly (readonly string[])[]) {
    const sky = contextOf(this.data, this.scope, this.place, canonicalUtc(time));
    if (!sky.ok) return null;
    const up = helpers.some((helper) =>
      helper.every((starId) => {
        const star = this.data.stars.value?.get(starId);
        const result = star && executeStar(star, sky.value.context);
        return (
          result?.kind === 'DIRECTION' &&
          result.direction.altitudeRadians >= COMFORTABLE_HELPER_ALTITUDE
        );
      }),
    );
    return { sun: sky.value.sunAltitudeRadians, up: up || helpers.length === 0 };
  }

  private helpers(routes = this.routes) {
    return routes.map((route) => helperStarIds(this.content, route)).filter((h) => h.length > 0);
  }

  live(now: number): PlannedNight {
    const helpers = this.helpers();
    const seen = this.look(now, helpers);
    const utc = canonicalUtc(now);
    const night = { nightId: nightIdOf(this.place.placeId, utc), place: this.place, utc };
    const light =
      !seen || seen.sun < DARK_SUN_ALTITUDE
        ? 'NIGHT'
        : seen.sun < DAY_SUN_ALTITUDE
          ? 'TWILIGHT'
          : 'DAY';
    const ready = seen?.up ?? false;
    return { night, light, ready, nextTime: ready ? null : this.next(now, helpers) };
  }

  /** The next dark moment with a helper well up: soon, or later in the year. */
  private next(now: number, helpers: readonly (readonly string[])[]): number | null {
    const minute = 60_000;
    const day = 1440 * minute;
    const start = Math.ceil(now / (15 * minute)) * 15 * minute;
    const works = (time: number) => {
      const seen = this.look(time, helpers);
      return seen !== null && seen.up && seen.sun < DARK_SUN_ALTITUDE;
    };
    for (let step = 1; step <= 144; step += 1)
      if (works(start + step * 15 * minute)) return start + step * 15 * minute;
    for (let days = 4; days <= 360; days += 4)
      for (let step = 0; step < 48; step += 1)
        if (works(start + days * day + step * 30 * minute))
          return start + days * day + step * 30 * minute;
    return null;
  }

  /**
   * A random dark night of the year from now. One of the phase's routes is drawn first, so
   * both northern helpers come up in the phase that uses either.
   */
  random(now: number): PlannedNight | null {
    // A phase that starts from al-Jady still tells the learner which helper leads there, so
    // its night has at least one of them well up.
    const own = this.helpers();
    const helpers = own.length > 0 ? own : this.helpers(this.content.routes);
    const wanted = own.length === 0 ? helpers : [own[randomInt(own.length)] as readonly string[]];
    for (const candidates of [wanted, helpers, own]) {
      for (let tries = 0; tries < 1500; tries += 1) {
        const time = now + randomInt(365 * 24 * 60) * 60_000;
        const seen = this.look(time, candidates);
        if (!seen || !seen.up || seen.sun >= DARK_SUN_ALTITUDE) continue;
        const utc = canonicalUtc(time);
        return {
          night: { nightId: nightIdOf(this.place.placeId, utc), place: this.place, utc },
          light: 'NIGHT',
          ready: true,
          nextTime: null,
        };
      }
    }
    return null;
  }
}
