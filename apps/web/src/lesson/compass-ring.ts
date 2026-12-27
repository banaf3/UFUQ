/**
 * The compass ring: the horizon drawn as a circle around the observer, in the sky's own 3D
 * projection, with a marker for the way the learner faces and the Qibla when the place has
 * one. The renderer names the eight compass points on it. It has no degree marks: outdoors
 * nobody can read them off the horizon.
 */
import { NAME_FONT } from '../explorer/sky-layers.js';
import { directionFromAltAz, type Vec3 } from '../sky/projection.js';
import type { SkyLabel, SkyLine } from '../sky/sky-types.js';

const DEG = Math.PI / 180;
const RING_ALTITUDE = 0;
const MARKER_TOP = 5 * DEG;

export const RING_COLOURS = {
  ring: 'rgba(159, 216, 196, 0.75)',
  heading: '#7fe3ff',
  qibla: '#ffd9a6',
} as const;

export interface CompassRingOptions {
  /** The bearing the learner faces (the view centre), or null for no marker. */
  readonly headingAzimuth: number | null;
  /** How high the marker stands, for a wide view (radians). */
  readonly markerTop?: number;
  /** The Qibla bearing to mark, or null. */
  readonly qiblaAzimuth: number | null;
}

const tick = (azimuth: number, top: number): Vec3[] => [
  directionFromAltAz(RING_ALTITUDE, azimuth),
  directionFromAltAz(top, azimuth),
];

export function compassRingLayers(options: CompassRingOptions): {
  lines: SkyLine[];
  labels: SkyLabel[];
} {
  const lines: SkyLine[] = [];
  const labels: SkyLabel[] = [];
  // The ring itself, all the way round (the part behind the viewer is simply out of view).
  const ring: Vec3[] = [];
  for (let degrees = 0; degrees <= 360; degrees += 2)
    ring.push(directionFromAltAz(RING_ALTITUDE, degrees * DEG));
  lines.push({ points: ring, color: RING_COLOURS.ring, width: 2 });
  if (options.qiblaAzimuth !== null) {
    const beam = qiblaBeamLayers(options.qiblaAzimuth);
    lines.push(...beam.lines);
    labels.push(...beam.labels);
  }
  if (options.headingAzimuth !== null) {
    lines.push({
      points: tick(options.headingAzimuth, options.markerTop ?? MARKER_TOP),
      color: RING_COLOURS.heading,
      width: 3,
    });
  }
  // The ring belongs to the ground: it stays put while the sky turns.
  return {
    lines: lines.map((line) => ({ ...line, fixed: true })),
    labels: labels.map((label) => ({ ...label, fixed: true })),
  };
}

const DIRECTION_LINE_TOP = 16 * DEG;

/**
 * Four lines standing on the horizon at the four main directions, all alike and without
 * letters: outdoors the learner points with an arm, on a screen these lines take its place.
 */
export function directionLineLayers(): SkyLine[] {
  return [0, 90, 180, 270].map((degrees) => ({
    points: tick(degrees * DEG, DIRECTION_LINE_TOP),
    color: RING_COLOURS.ring,
    width: 2,
    fixed: true,
  }));
}

const BEAM_TOP = 24 * DEG;
const BEAM_SEGMENTS = 24;
export const QIBLA_GREEN = { r: 110, g: 231, b: 140 } as const;

/**
 * The Qibla line: a green vertical line standing on the horizon at the Qibla bearing. It
 * is drawn as short segments whose opacity rises from the bottom and falls towards the top,
 * so it fades at both ends. Lessons show it after a correct Qibla answer; the walkthrough
 * shows it on its Qibla frame.
 */
export function qiblaBeamLayers(azimuth: number): { lines: SkyLine[]; labels: SkyLabel[] } {
  const lines: SkyLine[] = [];
  for (let i = 0; i < BEAM_SEGMENTS; i += 1) {
    const t0 = i / BEAM_SEGMENTS;
    const t1 = (i + 1) / BEAM_SEGMENTS;
    const middle = (t0 + t1) / 2;
    const alpha = Math.sin(Math.PI * middle) ** 1.5;
    lines.push({
      points: [
        directionFromAltAz(t0 * BEAM_TOP, azimuth),
        directionFromAltAz(t1 * BEAM_TOP, azimuth),
      ],
      color: `rgba(${QIBLA_GREEN.r}, ${QIBLA_GREEN.g}, ${QIBLA_GREEN.b}, ${alpha.toFixed(3)})`,
      width: 4,
    });
  }
  const labels: SkyLabel[] = [
    {
      direction: directionFromAltAz(BEAM_TOP + 2 * DEG, azimuth),
      text: 'القبلة',
      secondary: 'Qibla',
      color: `rgb(${QIBLA_GREEN.r}, ${QIBLA_GREEN.g}, ${QIBLA_GREEN.b})`,
      font: `700 15px ${NAME_FONT}`,
      secondaryFont: `500 12px ${NAME_FONT}`,
      priority: -1,
      offset: 0,
      fixed: true,
    },
  ];
  return { lines: lines.map((line) => ({ ...line, fixed: true })), labels };
}
