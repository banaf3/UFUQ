/**
 * Directions and heights in words a person can use outdoors: no degrees, and nothing that
 * depends on the watcher's own hand (owner requests 2026-12-27). A height is a share of the
 * way from the horizon to the point overhead, and a direction is found by halving the
 * quarter turn between two arms.
 */

const EIGHT = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;
export type EightPoint = (typeof EIGHT)[number];

const wrap360 = (degrees: number) => ((degrees % 360) + 360) % 360;
/** The nearest of the eight compass points. */
export const eightPoint = (azimuthDegrees: number): EightPoint =>
  EIGHT[Math.round(wrap360(azimuthDegrees) / 45) % 8] as EightPoint;

/** A height above the horizon as a share of the way up the sky (halfway is 45 degrees). */
export function heightWords(degrees: number): string {
  if (degrees < 3) return 'almost on the horizon';
  if (degrees < 12) return 'low, just above the horizon';
  if (degrees < 19) return 'about a sixth of the way up the sky';
  if (degrees < 26) return 'about a quarter of the way up the sky';
  if (degrees < 37) return 'about a third of the way up the sky';
  if (degrees < 53) return 'about halfway up the sky';
  if (degrees < 70) return 'about two thirds of the way up the sky';
  if (degrees < 80) return 'high, not far from the point over your head';
  return 'almost straight over your head';
}

/** Where a bearing lies among the eight compass points, in a phrase. */
export function betweenPoints(azimuthDegrees: number): string {
  const steps = wrap360(azimuthDegrees) / 45;
  const low = Math.floor(steps);
  const share = steps - low;
  const a = EIGHT[low % 8] as EightPoint;
  const b = EIGHT[(low + 1) % 8] as EightPoint;
  if (share < 0.12) return `almost exactly ${a}`;
  if (share > 0.88) return `almost exactly ${b}`;
  if (share >= 0.36 && share <= 0.64) return `halfway between ${a} and ${b}`;
  return share < 0.5
    ? `between ${a} and ${b}, closer to ${a}`
    : `between ${b} and ${a}, closer to ${b}`;
}

export interface TurnGuide {
  /** Step 1: from facing north to the two sides (arms) the direction lies between. */
  readonly sides: string;
  /** Step 2: halving between the sides until the direction is reached. */
  readonly halving: string;
  /** Where it is from the nearest compass point, and how to keep it. */
  readonly check: string;
  /** The points step 1 and step 2 mark on the horizon (degrees). */
  readonly sideAzimuths: readonly [number, number];
  readonly halfwayAzimuth: number;
}

/** How to reach a bearing from True North by quarter turns, arms and halves. */
export function turnGuide(azimuthDegrees: number, place: string): TurnGuide {
  const bearing = wrap360(azimuthDegrees);
  const quarter = Math.floor(bearing / 90);
  const low = quarter * 90;
  const high = low + 90;
  const middle = low + 45;
  const name = (degrees: number) => eightPoint(degrees);
  // Face the cardinal point that needs the smaller turn from north; the other side of the
  // quarter is then one stretched arm away.
  const leftward = bearing > 180;
  const [face, arm] = leftward ? [high % 360, low] : [low, high];
  const armSide = leftward ? 'left' : 'right';
  const sides =
    face === 0
      ? `In ${place}, face north and stretch out your ${armSide} arm. It points ${name(arm)}. The Qibla is somewhere between that arm and the way you face. From another city it can be on another side.`
      : `In ${place}, start from north and make one quarter turn to your ${armSide}. You face ${name(face)}. Now stretch out your ${armSide} arm: it points ${name(arm)}. The Qibla is somewhere between that arm and the way you face. From another city it can be on another side.`;
  const off = bearing - middle;
  const nearCardinal = off < 0 ? low : high;
  const fromCardinal = Math.abs(bearing - nearCardinal);
  let halving: string;
  if (fromCardinal <= 5.5)
    halving = `In ${place} the Qibla is ${betweenPoints(bearing)}. There is nothing left to divide: face ${name(nearCardinal)}.`;
  else if (Math.abs(off) <= 5.5)
    halving = `Divide that space in half. Halfway between ${name(face)} and ${name(arm)} is ${name(middle)}, and in ${place} that is the Qibla.`;
  else
    halving = `Divide that space in half: the middle is ${name(middle)}. In ${place} the Qibla is ${betweenPoints(bearing)}.`;
  const nearest = Math.round(bearing / 45) * 45;
  const rest = bearing - nearest;
  const check =
    Math.abs(rest) <= 3
      ? `Pick a building or a tree in that direction. It will show you the Qibla by day too.`
      : `That is ${Math.abs(rest) < 9 ? 'a little' : 'clearly'} to the ${rest > 0 ? 'right' : 'left'} of ${name(nearest)}. Pick a building or a tree there, so you can find it by day.`;
  return { sides, halving, check, sideAzimuths: [face, arm % 360], halfwayAzimuth: middle };
}

/** Where something at a bearing is for a person facing another bearing. */
export function relativeSide(facingDegrees: number, towardDegrees: number): string {
  const turn = wrap360(towardDegrees - facingDegrees + 180) - 180;
  const size = Math.abs(turn);
  const side = turn > 0 ? 'right' : 'left';
  if (size < 15) return 'straight in front of you';
  if (size < 60) return `in front of you, to the ${side}`;
  if (size < 115) return `on your ${side}`;
  if (size < 160) return `behind your ${side} shoulder`;
  return 'behind you';
}

/** Where east or west is from the point straight below a low star. */
export function belowWords(starAzimuthDegrees: number, point: 'east' | 'west'): string {
  const toPoint = wrap360((point === 'east' ? 90 : 270) - starAzimuthDegrees + 180) - 180;
  if (Math.abs(toPoint) < 1.5) return `The point straight below the row is ${point}.`;
  const side = toPoint > 0 ? 'right' : 'left';
  return `${point === 'east' ? 'East' : 'West'} is a little to the ${side} of the point straight below the row.`;
}

/** Where one star is seen from a thing, as the eye sees it (degrees right and up). */
export function besideWords(right: number, up: number, thing: string): string {
  const share = Math.abs(right) / Math.max(1e-9, Math.abs(up));
  const side = right > 0 ? 'right' : 'left';
  if (share >= 0.7) return `to the ${side} of ${thing}`;
  const height = `${up > 0 ? 'above' : 'below'} ${thing}`;
  return share >= 0.22 ? `${height}, to the ${side}` : height;
}

/** Which way to move the view from where the learner pointed to the answer. */
export function searchHint(rightDegrees: number, upDegrees: number): string {
  const parts: string[] = [];
  if (Math.abs(rightDegrees) > 4) parts.push(rightDegrees > 0 ? 'to the right' : 'to the left');
  if (Math.abs(upDegrees) > 4) parts.push(upDegrees > 0 ? 'higher' : 'lower');
  if (parts.length === 0) return 'You are very close.';
  const far = Math.hypot(rightDegrees, upDegrees) > 40;
  return `Look ${far ? 'well ' : ''}${parts.join(' and ')}.`;
}

/** Which way to keep turning toward a direction, without giving the angle away. */
export function turnHint(facingDegrees: number, targetDegrees: number): string {
  const turn = wrap360(targetDegrees - facingDegrees + 180) - 180;
  const size = Math.abs(turn);
  const side = turn > 0 ? 'right' : 'left';
  if (size > 135) return 'It is behind you.';
  if (size > 45) return `Keep turning to your ${side}.`;
  return `Turn a little more to your ${side}.`;
}

/**
 * How stars near due east climb, or near due west sink, seen from a northern latitude: the
 * paths lean over by the latitude, to the right in both cases.
 */
export function slantWords(latitudeDegrees: number, way: 'up' | 'down'): string {
  if (Math.abs(latitudeDegrees) < 8) return `almost straight ${way}`;
  const side = latitudeDegrees > 0 ? 'right' : 'left';
  return Math.abs(latitudeDegrees) < 20
    ? `leaning a little to the ${side}`
    : `at a slant, to the ${side}`;
}

/**
 * Where a star rises or sets. Close to north or south it says which side, because a star
 * always comes up on the east side and goes down on the west side.
 */
export function horizonPlace(azimuthDegrees: number): string {
  const point = eightPoint(azimuthDegrees);
  if (point !== 'north' && point !== 'south') return `in the ${point}`;
  return `a little ${wrap360(azimuthDegrees) < 180 ? 'east' : 'west'} of ${point}`;
}
