/**
 * The sky's daily turning, for the phase-1 animation (docs/LEARNING_PATH.md). Pure maths:
 * the star globe turns about the celestial pole of the observer's latitude, westward, so
 * stars rise in the east and set in the west. Display only; no answer depends on it.
 */
import type { Vec3 } from './projection.js';

/**
 * A turning sky: the axis (unit, east-north-up) and the animation speed. A speed of 0
 * holds the sky where it has turned to (paused); a new startKey starts again.
 */
export interface SkyTurn {
  readonly axis: Vec3;
  readonly radiansPerSecond: number;
  readonly startKey?: string;
  /** The moment a new start shows (rad from the loaded sky). It is shown at once. */
  readonly startRadians?: number;
  /** The turning stops here: the figure has crossed the sky. After startRadians. */
  readonly endRadians?: number;
}

/** How far the sky has turned westward since the loaded sky (rad), and from which start. */
export interface TurnState {
  readonly key: string | null;
  readonly elapsed: number;
}

export function startTurn(turn: SkyTurn | null): TurnState {
  return { key: turn ? (turn.startKey ?? '') : null, elapsed: turn?.startRadians ?? 0 };
}

/**
 * The turn after dt more seconds. The real sky only ever turns one way, from east to west,
 * so a learner never sees it move back: another moment is shown at once, not by turning.
 */
export function advance(state: TurnState, turn: SkyTurn | null, dt: number): TurnState {
  if (!turn || state.key !== (turn.startKey ?? '')) return startTurn(turn);
  const step = Math.max(0, turn.radiansPerSecond) * dt;
  if (turn.endRadians !== undefined)
    return {
      ...state,
      elapsed: Math.min(Math.max(state.elapsed, turn.endRadians), state.elapsed + step),
    };
  return step === 0 ? state : { ...state, elapsed: (state.elapsed + step) % (2 * Math.PI) };
}

/** The turning has reached its end and holds the sky there. */
export const turnEnded = (state: TurnState, turn: SkyTurn | null): boolean =>
  turn?.endRadians !== undefined && state.elapsed >= turn.endRadians;

/** The north celestial pole in east-north-up for a geodetic latitude in degrees. */
export function poleAxis(latitudeDegrees: number): Vec3 {
  const phi = (latitudeDegrees * Math.PI) / 180;
  return [0, Math.cos(phi), Math.sin(phi)];
}

/**
 * Row-major 3x3 rotation for the sky after it has turned by `elapsed` radians. The sky
 * goes round the pole counterclockwise for someone facing it: stars above it move west, stars
 * below it move back to the east. That is a right-handed rotation by -elapsed about the pole axis (Rodrigues' formula).
 */
export function turnMatrix(axis: Vec3, elapsed: number): number[] {
  const [x, y, z] = axis;
  const c = Math.cos(-elapsed);
  const s = Math.sin(-elapsed);
  const t = 1 - c;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}

/** Applies a row-major 3x3 matrix to a direction. */
export function applyTurn(m: readonly number[], v: Vec3): Vec3 {
  return [
    (m[0] as number) * v[0] + (m[1] as number) * v[1] + (m[2] as number) * v[2],
    (m[3] as number) * v[0] + (m[4] as number) * v[1] + (m[5] as number) * v[2],
    (m[6] as number) * v[0] + (m[7] as number) * v[1] + (m[8] as number) * v[2],
  ];
}
