/**
 * The sky's daily turning, for the phase-1 animation (docs/LEARNING_PATH.md). Pure maths:
 * the star globe turns about the celestial pole of the observer's latitude, westward, so
 * stars rise in the east and set in the west. Display only; no answer depends on it.
 */
import type { Vec3 } from './projection.js';

/**
 * A turning sky: the axis (unit, east-north-up) and the animation speed. A speed of 0
 * holds the sky where it has turned to (paused); a new startKey starts again from tonight.
 */
export interface SkyTurn {
  readonly axis: Vec3;
  readonly radiansPerSecond: number;
  readonly startKey?: string;
}

/** The north celestial pole in east-north-up for a geodetic latitude in degrees. */
export function poleAxis(latitudeDegrees: number): Vec3 {
  const phi = (latitudeDegrees * Math.PI) / 180;
  return [0, Math.cos(phi), Math.sin(phi)];
}

/**
 * Row-major 3x3 rotation for the sky after it has turned by `elapsed` radians. The sky
 * turns clockwise about the pole as seen from inside (the Earth turns the other way), which
 * is a right-handed rotation by -elapsed about the pole axis (Rodrigues' formula).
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
