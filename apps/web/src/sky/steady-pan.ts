/**
 * The camera's move from one lesson view to the next: one plain turn of the head. It keeps
 * one speed all the way, with a short soft start and stop, and never zooms out and back in.
 */
import { altAz, directionFromAltAz, type Vec3, type ViewState } from './projection.js';

const DEG = Math.PI / 180;
/** Turning speed (rad per second), and zoom speed (natural logarithm of the view's width). */
const TURN_SPEED = 55 * DEG;
const ZOOM_SPEED = 1.4;
/** The share of the time spent getting up to speed, and again slowing down. */
const SOFT = 0.15;
/** Higher than this the horizon is out of view, and azimuth says little. */
const HIGH = 65 * DEG;

export interface Pan {
  /** View at t in [0, 1]. */
  readonly at: (t: number) => ViewState;
  readonly durationMs: number;
}

/** The share of the way done after a share t of the time: even speed with soft ends. */
export function steady(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const speed = 1 / (1 - SOFT);
  if (t < SOFT) return (speed * t * t) / (2 * SOFT);
  if (t > 1 - SOFT) return 1 - (speed * (1 - t) ** 2) / (2 * SOFT);
  return speed * (t - SOFT / 2);
}

/** The angle between the centres of two views (rad). */
export function viewAngle(from: ViewState, to: ViewState): number {
  const a = directionFromAltAz(from.altitude, from.azimuth);
  const b = directionFromAltAz(to.altitude, to.azimuth);
  return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
}

export function steadyPan(from: ViewState, to: ViewState): Pan {
  const angle = viewAngle(from, to);
  const zoom = Math.log(to.fov / from.fov);
  const turn = Math.atan2(Math.sin(to.azimuth - from.azimuth), Math.cos(to.azimuth - from.azimuth));
  const a = directionFromAltAz(from.altitude, from.azimuth);
  const b = directionFromAltAz(to.altitude, to.azimuth);
  const high = Math.max(from.altitude, to.altitude) > HIGH && angle > 1e-6 && angle < 3;
  const at = (t: number): ViewState => {
    if (t <= 0) return from;
    if (t >= 1) return to;
    const p = steady(t);
    const fov = from.fov * Math.exp(zoom * p);
    if (!high)
      return {
        projection: to.projection,
        azimuth: from.azimuth + turn * p,
        altitude: from.altitude + (to.altitude - from.altitude) * p,
        fov,
      };
    const [wa, wb] = [Math.sin((1 - p) * angle), Math.sin(p * angle)];
    const s = Math.sin(angle);
    const centre = [0, 1, 2].map((k) => (a[k]! * wa + b[k]! * wb) / s) as unknown as Vec3;
    const { altitude, azimuth } = altAz(centre);
    return {
      projection: to.projection,
      altitude,
      azimuth: Math.cos(altitude) < 1e-4 ? from.azimuth : azimuth,
      fov,
    };
  };
  const seconds = Math.max(angle / TURN_SPEED, Math.abs(zoom) / ZOOM_SPEED);
  return { at, durationMs: Math.min(1900, Math.max(450, seconds * 1000)) };
}
