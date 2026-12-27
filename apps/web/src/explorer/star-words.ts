import type { SkyViewV2 } from '@ufuq/contracts';

/**
 * A star without an Arabic name: its modern name, else how bright it looks. Catalogue
 * numbers mean nothing to a reader.
 */
export function plainStarName(sky: SkyViewV2, index: number): string {
  const modern = sky.modernNames.find((name) => name.starIndex === index);
  if (modern) return modern.name;
  const magnitude = sky.stars.visualMagnitudes[index];
  return magnitude !== undefined && magnitude < 2.6 ? 'Bright star' : 'Fainter star';
}

/** How bright a star looks, in words. */
export function brightnessWords(magnitude: number | null | undefined): string {
  if (magnitude === undefined || magnitude === null) return 'A star';
  if (magnitude < 1.5) return 'One of the brightest stars';
  if (magnitude < 2.6) return 'A bright star';
  if (magnitude < 4) return 'Easy to see on a clear night';
  if (magnitude < 5) return 'Faint; look for it away from city lights';
  return 'Very faint; it needs a dark sky';
}
