/** Geometric position of a complete set of members in one simulated sky. */
export function figureHorizon(
  members: readonly string[],
  upComponent: (id: string) => number | undefined,
) {
  const heights = members.map(upComponent);
  if (!heights.length || heights.some((z) => z === undefined)) return 'UNAVAILABLE';
  if (heights.every((z) => z !== undefined && z > 0)) return 'ABOVE';
  if (heights.every((z) => z !== undefined && z < 0)) return 'BELOW';
  return 'INTERSECTS';
}
