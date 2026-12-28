/**
 * Sky lines as one buffer for the graphics card. Lines are drawn in the same picture as the
 * stars and by the same projection, so a line can never lag behind its stars while the sky
 * or the camera moves, and moving costs no work per line outside the graphics card. Pure.
 */
import { STAR_BASE_RADIUS, starSprite } from './star-appearance.js';
import type { SkyLine } from './sky-types.js';

/** Floats per vertex of each attribute, in the order the shader names them. */
export const LINE_ATTRIBUTES = {
  /** The two ends of this vertex's segment, east-north-up. */
  aFrom: 3,
  aTo: 3,
  /** Which end this corner is at (0 or 1), and which side of the line (-1 or 1). */
  aCorner: 2,
  /** Distance along the line at each end and in all (rad). */
  aAlong: 3,
  aColor: 4,
  /** Width, dash and gap (px), and the kind of line (LINE_KIND). */
  aStyle: 4,
  /** Empty pixels at each end, and whether the star margin is added to them. */
  aTrim: 3,
  /** When tracing starts (ms after `epoch`) and how long it takes. */
  aTime: 2,
} as const;
export type LineAttribute = keyof typeof LINE_ATTRIBUTES;

/** Moves with the sky, stays put, or hangs straight down from a star; +4 ends at the horizon. */
export const LINE_KIND = { SKY: 0, FIXED: 1, VERTICAL: 2, TO_HORIZON: 4 } as const;

/** A line that is not to be traced yet starts long after anything else. */
const NEVER = 1e9;
/** A vertical line is straight on screen only in short pieces. */
const VERTICAL_PIECES = 24;

export interface LineBuffers {
  readonly attributes: Readonly<Record<LineAttribute, Float32Array>>;
  readonly index: Uint32Array;
  readonly epoch: number;
  /** When the last tracing line is complete (performance.now), or 0 when none is tracing. */
  readonly tracedAt: number;
}

/** "#rgb", "#rrggbb" and "rgb(...)", with commas or spaces, as red, green, blue and opacity (0 to 1). */
export function parseColour(text: string): [number, number, number, number] {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const channel = (at: number) => Number.parseInt(full.slice(at, at + 2), 16) / 255;
    return [channel(0), channel(2), channel(4), 1];
  }
  const numbers = /^rgba?\(([^)]+)\)$/
    .exec(text)?.[1]
    ?.trim()
    .split(/[\s,/]+/)
    .map(Number);
  if (!numbers || numbers.length < 3 || numbers.some((n) => !Number.isFinite(n)))
    throw new Error(`Unknown line colour ${text}`);
  const [r, g, b, a = 1] = numbers as [number, number, number, number?];
  return [r / 255, g / 255, b / 255, a];
}

export function lineBuffers(lines: readonly SkyLine[], limitingMagnitude: number): LineBuffers {
  // Times are kept from the first trace, so they stay exact in the graphics card's numbers.
  const starts = lines.map((line) => line.drawFrom ?? Infinity).filter(Number.isFinite);
  const epoch = starts.length > 0 ? Math.min(...starts) : 0;
  const data = Object.fromEntries(
    Object.keys(LINE_ATTRIBUTES).map((name) => [name, [] as number[]]),
  ) as Record<LineAttribute, number[]>;
  const index: number[] = [];
  let tracedAt = 0;
  for (const line of lines) {
    const vertical = line.vertical === true;
    const points = line.points;
    const first = points[0];
    if (!first || points.length < 2) continue;
    // Along a vertical line the distance is a share of the star's height at that moment.
    const distances = [0];
    if (vertical) for (let i = 1; i <= VERTICAL_PIECES; i += 1) distances.push(i / VERTICAL_PIECES);
    else
      for (let i = 1; i < points.length; i += 1) {
        const [a, b] = [points[i - 1]!, points[i]!];
        const chord = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        distances.push(distances[i - 1]! + 2 * Math.asin(Math.min(1, chord / 2)));
      }
    const total = distances.at(-1)!;
    if (total <= 0) continue;
    const colour = parseColour(line.color);
    const kind =
      (vertical ? LINE_KIND.VERTICAL : line.fixed ? LINE_KIND.FIXED : LINE_KIND.SKY) +
      (line.toHorizon ? LINE_KIND.TO_HORIZON : 0);
    const trim = (magnitude: number | undefined) =>
      magnitude === undefined
        ? (line.trim ?? 0)
        : 1.25 * starSprite(magnitude, limitingMagnitude, STAR_BASE_RADIUS).radius;
    const trims = [
      trim(line.endMagnitudes?.[0]),
      trim(line.endMagnitudes?.[1]),
      line.endMagnitudes ? 1 : 0,
    ];
    const traced = line.drawFrom !== undefined && line.drawMs !== undefined;
    const begins = traced ? Math.min(NEVER, line.drawFrom! - epoch) : -NEVER;
    const lasts = traced ? Math.max(1, line.drawMs!) : 1;
    if (traced && begins < NEVER) tracedAt = Math.max(tracedAt, line.drawFrom! + lasts);
    for (let i = 1; i < distances.length; i += 1) {
      const from = vertical ? first : points[i - 1]!;
      const to = vertical ? first : points[i]!;
      const base = data.aCorner.length / 2;
      for (const end of [0, 1])
        for (const side of [-1, 1]) {
          data.aFrom.push(...from);
          data.aTo.push(...to);
          data.aCorner.push(end, side);
          data.aAlong.push(distances[i - 1]!, distances[i]!, total);
          data.aColor.push(...colour);
          data.aStyle.push(line.width, line.dash?.[0] ?? 0, line.dash?.[1] ?? 0, kind);
          data.aTrim.push(...trims);
          data.aTime.push(begins, lasts);
        }
      index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  return {
    attributes: Object.fromEntries(
      Object.entries(data).map(([name, values]) => [name, new Float32Array(values)]),
    ) as Record<LineAttribute, Float32Array>,
    index: new Uint32Array(index),
    epoch,
    tracedAt,
  };
}

/** Needs PROJECT_GLSL (the stars' projection) before it. */
export const LINE_VERTEX_BODY = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec2 aCorner;
attribute vec3 aAlong;
attribute vec4 aColor;
attribute vec4 aStyle;
attribute vec3 aTrim;
attribute vec2 aTime;
uniform mat3 uTurn;
uniform float uNow;
varying vec4 vColor;
varying vec4 vStyle;
varying vec2 vTrim;
varying float vAlong;
varying float vTotal;
varying float vTraced;
varying float vPixels;
varying float vAcross;
varying float vUp;
const float FAR = 1e9;
vec3 place(vec3 p) {
  vec3 v = uRot * p;
  float rho = angleFromCentre(v);
  // Next to the point behind the viewer a short line would be drawn across the whole map.
  float limit = uProjection == 0 ? 2.6 : uProjection == 2 || uProjection == 3 ? 2.95 : uMaxRho;
  float planar = length(v.xy);
  vec2 dir = planar > 1e-9 ? v.xy / planar : vec2(0.0);
  return vec3(dir * radial(min(rho, limit)) * uScale, rho > limit ? 1.0 : 0.0);
}
vec3 below(vec3 star, float share) {
  float height = asin(clamp(star.z, -1.0, 1.0)) * (1.0 - share);
  return vec3(normalize(star.xy) * cos(height), sin(height));
}
void main() {
  bool toHorizon = aStyle.w > 3.5;
  float kind = toHorizon ? aStyle.w - 4.0 : aStyle.w;
  bool fixedLine = kind > 0.5 && kind < 1.5;
  bool vertical = kind > 1.5;
  vec3 from = fixedLine ? aFrom : uTurn * aFrom;
  vec3 to = fixedLine ? aTo : uTurn * aTo;
  float reach = 1.0;
  bool hidden = false;
  if (vertical) {
    reach = asin(clamp(from.z, -1.0, 1.0));
    hidden = reach <= 0.0;
    vec3 star = from;
    from = below(star, aAlong.x);
    to = below(star, aAlong.y);
  }
  vec3 a = place(from);
  vec3 b = place(to);
  vec2 run = b.xy - a.xy;
  float pixels = length(run);
  if (hidden || a.z > 0.5 || b.z > 0.5 || pixels < 1e-6) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 across = vec2(-run.y, run.x) / pixels;
  // Heavy lines get thinner in a wide view, like the stars; fine lines keep their width.
  float width = max(min(aStyle.x, 1.1), aStyle.x * min(1.0, uZoom));
  // One pixel more on each side leaves room for the soft edge.
  float reachOut = width * 0.5 + 1.0;
  vec2 at = mix(a.xy, b.xy, aCorner.x) + across * aCorner.y * reachOut;
  gl_Position = vec4(at / uHalf, 0.0, 1.0);
  float margin = aTrim.z > 0.5 ? max(2.0, 0.0034907 * uScale) : 0.0;
  vColor = aColor;
  vStyle = vec4(width, aStyle.y, aStyle.z, toHorizon || vertical ? 1.0 : 0.0);
  vTrim = aTrim.xy * uZoom + margin;
  vAlong = mix(aAlong.x, aAlong.y, aCorner.x) * reach;
  vTotal = aAlong.z * reach;
  vTraced = clamp((uNow - aTime.x) / aTime.y, 0.0, 1.0);
  vPixels = pixels / max(1e-6, (aAlong.y - aAlong.x) * reach);
  vAcross = aCorner.y * reachOut;
  vUp = mix(from.z, to.z, aCorner.x);
}
`;

export const LINE_FRAGMENT = /* glsl */ `
uniform float uGround;
uniform float uScale;
varying vec4 vColor;
varying vec4 vStyle;
varying vec2 vTrim;
varying float vAlong;
varying float vTotal;
varying float vTraced;
varying float vPixels;
varying float vAcross;
varying float vUp;
void main() {
  if (vTraced <= 0.0 || vAlong > vTraced * vTotal) discard;
  float alpha = vColor.a * (1.0 - smoothstep(vStyle.x * 0.5 - 0.5, vStyle.x * 0.5 + 0.5, abs(vAcross)));
  if (uGround > 0.5 && vUp < 0.0) {
    // Solid ground hides the line; see-through ground dims it, except a guide to the horizon.
    if (uGround < 1.5 || vStyle.w > 0.5) discard;
    alpha *= 0.55;
  }
  // A short line keeps at least half its length.
  float most = vTotal * vPixels * 0.25;
  if (vAlong * vPixels < min(vTrim.x, most)) discard;
  if (vTraced >= 1.0 && (vTotal - vAlong) * vPixels < min(vTrim.y, most)) discard;
  float period = vStyle.y + vStyle.z;
  if (period > 0.0 && mod(vAlong * uScale, period) > vStyle.y) discard;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(vColor.rgb, alpha);
}
`;
