/** Renderer input types and screen-space helpers (no JSX, so pure modules and tests can use them). */
import type { Vec3 } from './projection.js';

export interface SkyCanvasStar {
  readonly enu: Vec3;
  readonly magnitude: number;
  readonly colorIndexBV: number | null;
}

export interface SkyLine {
  readonly points: readonly Vec3[];
  readonly color: string;
  readonly width: number;
  readonly dash?: readonly number[];
  /** Pixels left empty at each end, so a figure line stops short of its stars. */
  readonly trim?: number;
  /**
   * Magnitudes of the two stars a line joins: each end then stops short by that star's
   * drawn radius plus a margin (overrides trim).
   */
  readonly endMagnitudes?: readonly [number, number];
  /**
   * Draws the line progressively from its first point: performance.now() when drawing
   * starts and how long it takes (lesson walkthroughs trace from one figure to the next).
   */
  readonly drawFrom?: number;
  readonly drawMs?: number;
  /** Stays put while the sky turns (horizon items such as the compass ring). */
  readonly fixed?: boolean;
  /**
   * Straight down from the star at points[0] to the horizon, recomputed as the sky turns,
   * and drawn only while that star is above the horizon.
   */
  readonly vertical?: boolean;
  /** Ends at the horizon even when the ground is see-through (a guide to a direction). */
  readonly toHorizon?: boolean;
}

/** A ring around one star, or a flat disc behind it, in screen pixels. */
export interface SkyMark {
  readonly direction: Vec3;
  readonly color: string;
  readonly kind: 'RING' | 'DISC';
  readonly drawFrom?: number;
}

/** The pixel size in a canvas font string such as "500 16px Tajawal" (14 if absent). */
export function fontPixels(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  return match ? Number(match[1]) : 14;
}

export interface SkyLabel {
  /** Set when the label can be clicked (passed to onPickLabel). */
  readonly id?: string;
  readonly direction: Vec3;
  /** Further anchors, best first, tried when every place around `direction` is taken. */
  readonly alternatives?: readonly Vec3[];
  /** The label stands above the highest of these on the screen (a whole figure), as it turns. */
  readonly above?: readonly Vec3[];
  /** The label is first tried centred on `direction` (the middle of a figure). */
  readonly centred?: boolean;
  /** Callouts first try beside their star, with clearance for its highlight ring. */
  readonly beside?: boolean;
  readonly text: string;
  readonly secondary?: string;
  readonly color: string;
  readonly font: string;
  /** Font of the secondary line (default: the UI font at 11 px). */
  readonly secondaryFont?: string;
  /** A dark edge, only for the few words that stand on a line. */
  readonly edged?: boolean;
  /** Lower is drawn first and wins collisions. */
  readonly priority: number;
  /** Shown only while the field of view is at most this (rad). */
  readonly maxFov?: number;
  /**
   * Vertical offset in CSS pixels (positive is upwards). A label with an offset that would
   * overlap a label already drawn moves to the mirror place on the other side of its
   * anchor, then beside it (right, then left), then the same places around each of its
   * alternatives; if every place is taken it is not drawn.
   */
  readonly offset?: number;
  /** Stays put while the sky turns (horizon items such as the compass letters). */
  readonly fixed?: boolean;
}
