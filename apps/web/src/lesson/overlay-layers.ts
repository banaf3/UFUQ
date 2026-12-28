/**
 * Server-issued overlays as renderer lines and labels, shared by the lesson and the
 * walkthrough. Only what the server issued is drawn: figure lines without names while
 * support fades (report storyboard figure 3-6), names and guides when guided.
 */
import type { SkyOverlayV2 } from '@ufuq/contracts';

import { NAME_FONT } from '../explorer/sky-layers.js';
import { qiblaBeamLayers } from './compass-ring.js';
import { applyTurn, turnMatrix } from '../sky/sky-turn.js';
import { horizonPointBelow } from '../scene/mapping.js';
import {
  directionFromAltAz,
  greatCircle,
  greatCircleRay,
  meanDirection,
  strokeCrossing,
  type Vec3,
} from '../sky/projection.js';
import type { SkyLabel, SkyLine, SkyMark } from '../sky/sky-types.js';

const DEG = Math.PI / 180;

/** Colours of the explorer, so a lesson looks like the sky the learner explored. */
export const LESSON_COLOURS = {
  figureLine: 'rgba(78, 116, 196, 0.6)',
  focusLine: 'rgba(140, 182, 255, 0.95)',
  pastLine: 'rgba(110, 150, 220, 0.55)',
  figureName: 'rgb(159 194 241)',
  childName: 'rgb(135 165 205)',
  starName: 'rgb(168, 167, 165)',
  outline: 'rgba(232, 180, 79, 0.95)',
  guide: 'rgba(127, 227, 255, 0.95)',
  vertical: 'rgba(166, 247, 200, 0.95)',
  qibla: 'rgba(255, 196, 120, 0.95)',
  path: 'rgba(255, 214, 140, 0.8)',
  pathLabel: 'rgb(255 222 165)',
  highlight: 'rgba(255, 224, 160, 1)',
} as const;

/** Callout colours match the words: the orange star is ringed in orange. */
const CALLOUT_COLOURS = { GOLD: '#ffdc93', ORANGE: '#ffab73', BLUE: '#a9cdff' } as const;

export interface LayerOptions {
  /** The Qibla line is drawn and named on the compass ring in the same view. */
  readonly qiblaNamed?: boolean;
  /** Draw progressively from this performance.now() time (walkthrough tracing). */
  readonly drawFrom?: number;
  readonly drawMs?: number;
  /** Earlier walkthrough frames stay on the sky, dimmer. */
  readonly past?: boolean;
  /**
   * The sky turns: guide rays keep their whole length (the ground hides what is below)
   * instead of being cut where the horizon is at the start.
   */
  readonly turning?: boolean;
}

const font = (weight: number, size: number) => `${weight} ${size}px ${NAME_FONT}`;

/**
 * Points along the horizon between two azimuths (rad), the short way round: the Qibla at
 * Pekan (about 292 degrees) is drawn as the turn of about 68 degrees west from north.
 */
function horizonArc(start: number, end: number): Vec3[] {
  const clockwise = (((end - start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const [from, span] = clockwise <= Math.PI ? [start, clockwise] : [end, 2 * Math.PI - clockwise];
  const steps = Math.max(2, Math.ceil(span / (1.5 * DEG)));
  return Array.from({ length: steps + 1 }, (_, i) =>
    directionFromAltAz(0.002, from + (span * i) / steps),
  );
}

/** A closed ring of directions at an angular radius around a centre (a crossing mark). */
function smallCircle(centre: Vec3, radius: number): Vec3[] {
  const helper: Vec3 = Math.abs(centre[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = normalised([
    centre[1] * helper[2] - centre[2] * helper[1],
    centre[2] * helper[0] - centre[0] * helper[2],
    centre[0] * helper[1] - centre[1] * helper[0],
  ]);
  const v: Vec3 = [
    centre[1] * u[2] - centre[2] * u[1],
    centre[2] * u[0] - centre[0] * u[2],
    centre[0] * u[1] - centre[1] * u[0],
  ];
  return Array.from({ length: 25 }, (_, i) => {
    const t = (2 * Math.PI * i) / 24;
    return normalised(
      [0, 1, 2].map(
        (k) =>
          Math.cos(radius) * (centre[k] as number) +
          Math.sin(radius) * (Math.cos(t) * (u[k] as number) + Math.sin(t) * (v[k] as number)),
      ) as unknown as Vec3,
    );
  });
}

function normalised(v: Vec3): Vec3 {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** The highest of some directions (a name above it covers none of the others). */
function highest(directions: readonly Vec3[]): Vec3 | null {
  return directions.reduce<Vec3 | null>((top, d) => (top && top[2] >= d[2] ? top : d), null);
}

export function overlayLayers(
  overlays: readonly SkyOverlayV2[],
  enuOf: (handle: string) => Vec3 | undefined,
  options: LayerOptions = {},
): { lines: SkyLine[]; labels: SkyLabel[]; marks: SkyMark[] } {
  const lines: SkyLine[] = [];
  const labels: SkyLabel[] = [];
  const marks: SkyMark[] = [];
  const markTiming = options.drawFrom === undefined ? {} : { drawFrom: options.drawFrom };
  const timing =
    options.drawFrom === undefined
      ? {}
      : { drawFrom: options.drawFrom, drawMs: options.drawMs ?? 1200 };
  const line = (points: Vec3[], style: Omit<SkyLine, 'points'>) =>
    lines.push({ ...style, ...timing, points });
  const arc = (from: Vec3 | undefined, to: Vec3 | undefined, style: Omit<SkyLine, 'points'>) => {
    if (from && to) line(greatCircle(from, to), style);
  };
  const past = options.past === true;
  const clip = options.turning !== true;
  // The figure being taught carries its name above its highest star, in the colour of its
  // lines; in the middle the name would hide the shape the learner is looking for.
  const taught = new Set(
    overlays.flatMap((o) =>
      o.kind === 'FIGURE_HIGHLIGHT' ? [[...o.memberHandles].sort().join()] : [],
    ),
  );
  for (const overlay of overlays) {
    if (overlay.kind === 'FIGURE_LINES') {
      for (const [a, b] of overlay.segments)
        arc(enuOf(a), enuOf(b), {
          color: past ? LESSON_COLOURS.pastLine : LESSON_COLOURS.figureLine,
          width: 1.1,
          trim: 6,
        });
    } else if (overlay.kind === 'FIGURE_NAMES') {
      for (const figure of overlay.figures) {
        const members = figure.memberHandles.map(enuOf).filter((d): d is Vec3 => d !== undefined);
        const isTaught = taught.has([...figure.memberHandles].sort().join());
        const anchor = isTaught ? highest(members) : meanDirection(members);
        if (!anchor) continue;
        if (isTaught) {
          labels.push({
            direction: anchor,
            above: members,
            text: figure.arabic,
            secondary: figure.transliteration,
            color: LESSON_COLOURS.highlight,
            font: font(700, 17),
            secondaryFont: font(600, 15),
            priority: -0.9,
            offset: 40,
          });
          continue;
        }
        labels.push({
          direction: anchor,
          centred: true,
          text: figure.arabic,
          secondary: figure.transliteration,
          color: figure.child ? LESSON_COLOURS.childName : LESSON_COLOURS.figureName,
          font: font(500, figure.child ? 12 : 16),
          secondaryFont: font(500, figure.child ? 13 : 16),
          priority: figure.child ? 1 : 0,
          offset: 22,
        });
      }
      for (const star of overlay.stars) {
        const direction = enuOf(star.handle);
        if (!direction) continue;
        const weight = star.guidanceTarget ? 700 : 500;
        labels.push({
          direction,
          text: star.arabic,
          secondary: star.transliteration,
          color: LESSON_COLOURS.starName,
          font: font(weight, 12),
          secondaryFont: font(weight, 13),
          priority: star.guidanceTarget ? -0.5 : 2,
          offset: -16,
        });
      }
    } else if (overlay.kind === 'PATTERN_OUTLINE') {
      for (const [a, b] of overlay.segments)
        arc(enuOf(a), enuOf(b), { color: LESSON_COLOURS.outline, width: 1.8, trim: 6 });
      const anchor = highest(
        overlay.memberHandles.map(enuOf).filter((d): d is Vec3 => d !== undefined),
      );
      const label = overlay.labels.find((l) => l.script !== null) ?? overlay.labels[0];
      if (anchor && label) {
        labels.push({
          direction: anchor,
          text: label.script ?? label.transliteration ?? '',
          ...(label.script && label.transliteration ? { secondary: label.transliteration } : {}),
          color: '#f2c86a',
          font: font(500, 16),
          secondaryFont: font(500, 13),
          priority: -1,
          offset: 38,
        });
      }
    } else if (overlay.kind === 'GUIDE_ARC') {
      for (let i = 1; i < overlay.handles.length; i += 1)
        arc(enuOf(overlay.handles[i - 1] as string), enuOf(overlay.handles[i] as string), {
          color: LESSON_COLOURS.guide,
          width: 1.8,
          dash: [8, 6],
        });
    } else if (overlay.kind === 'GUIDE_RAY') {
      const from = enuOf(overlay.fromHandle);
      const through = enuOf(overlay.throughHandle);
      if (from && through) {
        const ray = greatCircleRay(from, through, overlay.extensionRatio, undefined, clip);
        if (ray.points.length >= 2) {
          line(ray.points, {
            color: LESSON_COLOURS.guide,
            width: 1.8,
            dash: [8, 6],
            toHorizon: true,
          });
        }
      }
    } else if (overlay.kind === 'GUIDE_CONVERGENCE') {
      const [first, second] = overlay.strokes.map(([a, b]) => [enuOf(a), enuOf(b)] as const);
      const through = enuOf(overlay.throughHandle);
      if (first?.[0] && first[1] && second?.[0] && second[1] && through) {
        const meet = strokeCrossing([first[0], first[1]], [second[0], second[1]]);
        if (meet) {
          // Each stroke continues from its second star to the crossing, thinner than the guide.
          for (const stroke of [first, second])
            line(greatCircle(stroke[1] as Vec3, meet), {
              color: LESSON_COLOURS.guide,
              width: 1.2,
              dash: [4, 5],
            });
          line(smallCircle(meet, 0.7 * DEG), { color: LESSON_COLOURS.guide, width: 1.4 });
          const ray = greatCircleRay(meet, through, overlay.extensionRatio, undefined, clip);
          if (ray.points.length >= 2)
            line(ray.points, { color: LESSON_COLOURS.guide, width: 1.8, dash: [8, 6] });
        }
      }
    } else if (overlay.kind === 'GUIDE_ARC_PARTIAL') {
      arc(enuOf(overlay.fromHandle), overlay.endEnu, {
        color: LESSON_COLOURS.guide,
        width: 1.8,
        dash: [8, 6],
      });
    } else if (overlay.kind === 'VERTICAL_TO_HORIZON') {
      const from = enuOf(overlay.fromHandle);
      // Recomputed from where the star is as the sky turns.
      if (from)
        arc(from, horizonPointBelow(from), {
          color: LESSON_COLOURS.vertical,
          width: 1.8,
          dash: [6, 6],
          vertical: true,
        });
    } else if (overlay.kind === 'DAILY_PATH') {
      const star = enuOf(overlay.handle);
      if (star) {
        // The circle the star travels around the pole; it stays put as the sky turns, so
        // the star runs along it, and the ground hides the part below the horizon.
        const axis = overlay.axisEnu as Vec3;
        const steps = 180;
        line(
          Array.from({ length: steps + 1 }, (_, i) =>
            applyTurn(turnMatrix(axis, (2 * Math.PI * i) / steps), star),
          ),
          { color: LESSON_COLOURS.path, width: 1.5, dash: [5, 5], fixed: true },
        );
        const mark = (azimuth: number, text: string) => {
          line([directionFromAltAz(0, azimuth), directionFromAltAz(2.5 * DEG, azimuth)], {
            color: LESSON_COLOURS.pathLabel,
            width: 2,
            fixed: true,
          });
          labels.push({
            direction: directionFromAltAz(2.5 * DEG, azimuth),
            text,
            color: LESSON_COLOURS.pathLabel,
            font: font(600, 13),
            priority: -0.8,
            edged: true,
            offset: 14,
            fixed: true,
          });
        };
        if (overlay.risingAzimuthRadians !== null) mark(overlay.risingAzimuthRadians, 'Rises here');
        if (overlay.settingAzimuthRadians !== null)
          mark(overlay.settingAzimuthRadians, 'Sets here');
        labels.push({
          direction: overlay.highestEnu as Vec3,
          text: 'Highest',
          color: LESSON_COLOURS.pathLabel,
          font: font(600, 13),
          priority: -0.7,
          edged: true,
          // Under the path: above it the figure passes, close by on a small screen.
          offset: -16,
          fixed: true,
        });
      }
    } else if (overlay.kind === 'FIGURE_HIGHLIGHT') {
      if (past) continue;
      for (const [a, b] of overlay.segments)
        arc(enuOf(a), enuOf(b), {
          color: LESSON_COLOURS.highlight,
          width: 3,
          trim: 7,
        });
      for (const handle of overlay.memberHandles) {
        const direction = enuOf(handle);
        if (direction)
          marks.push({
            direction,
            kind: 'DISC',
            color: 'rgba(255, 214, 138, 0.28)',
            ...markTiming,
          });
      }
    } else if (overlay.kind === 'STAR_CALLOUT') {
      const direction = enuOf(overlay.handle);
      if (!direction || past) continue;
      const color = CALLOUT_COLOURS[overlay.tone];
      marks.push({ direction, kind: 'RING', color, ...markTiming });
      labels.push({
        direction,
        text: overlay.text,
        color,
        font: font(700, 14),
        priority: -1.5,
        edged: true,
        beside: true,
        offset: -28,
      });
    } else if (overlay.kind === 'HORIZON_MARKS') {
      for (const mark of overlay.marks) {
        if (mark.target) continue; // The compass ring draws the Qibla itself.
        line(
          [
            directionFromAltAz(0, mark.azimuthRadians),
            directionFromAltAz(9 * DEG, mark.azimuthRadians),
          ],
          { color: LESSON_COLOURS.guide, width: 2.6, fixed: true },
        );
        // The sky already names the eight compass points on the ground line.
        const eighth = mark.azimuthRadians / (45 * DEG);
        if (Math.abs(eighth - Math.round(eighth)) < 0.02) continue;
        labels.push({
          direction: directionFromAltAz(9 * DEG, mark.azimuthRadians),
          text: mark.text,
          color: '#c9f1ff',
          font: font(700, 16),
          priority: -1.2,
          offset: 14,
          fixed: true,
        });
      }
    } else if (overlay.kind === 'QIBLA_MARK') {
      const beam = qiblaBeamLayers(overlay.azimuthRadians);
      lines.push(...beam.lines);
      labels.push(...beam.labels);
    } else if (overlay.kind === 'HORIZON_ARC') {
      line(horizonArc(overlay.fromAzimuthRadians, overlay.toAzimuthRadians), {
        color: LESSON_COLOURS.qibla,
        width: 2.2,
      });
      // The compass ring's own Qibla line is already named.
      if (options.qiblaNamed) continue;
      labels.push({
        direction: directionFromAltAz(3 * DEG, overlay.toAzimuthRadians),
        text: 'القبلة',
        secondary: overlay.label,
        color: '#ffd9a6',
        font: font(700, 16),
        secondaryFont: font(500, 13),
        priority: -1,
        offset: 20,
      });
    } else if (overlay.kind === 'STAR_LABEL') {
      const direction = enuOf(overlay.handle);
      const label = overlay.labels.find((l) => l.script) ?? overlay.labels[0];
      if (direction && label) {
        labels.push({
          direction,
          text: label.script ?? label.transliteration ?? '',
          ...(label.script && label.transliteration ? { secondary: label.transliteration } : {}),
          color: '#f6e7b4',
          font: font(500, 15),
          secondaryFont: font(500, 12),
          priority: 0,
          offset: 22,
        });
      }
    }
  }
  return { lines, labels, marks };
}

/** The guide and history texts of the issued overlays, for the side panel. */
export function guideTexts(overlays: readonly SkyOverlayV2[]): { key: string; text: string }[] {
  const texts = overlays.flatMap((overlay) => {
    if (
      overlay.kind === 'GUIDE_ARC' ||
      overlay.kind === 'GUIDE_RAY' ||
      overlay.kind === 'GUIDE_CONVERGENCE' ||
      overlay.kind === 'GUIDE_ARC_PARTIAL' ||
      overlay.kind === 'HORIZON_ARC'
    )
      return [{ key: overlay.relationshipId, text: overlay.explanation }];
    if (overlay.kind === 'VERTICAL_TO_HORIZON')
      return [{ key: overlay.relationshipId, text: overlay.explanation }];
    return [];
  });
  return texts.filter((entry) => entry.text.trim().length > 0);
}
