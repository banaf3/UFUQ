import { expect, it } from 'vitest';

import { figureHorizon } from './figure-horizon.js';

it('distinguishes a complete figure, a split pair, the boundary and missing members', () => {
  const up = new Map([
    ['a', 0.5],
    ['b', -0.1],
    ['c', 0],
  ]);
  const position = (members: string[]) => figureHorizon(members, (id) => up.get(id));
  expect(position(['a'])).toBe('ABOVE');
  expect(position(['b'])).toBe('BELOW');
  expect(position(['a', 'b'])).toBe('INTERSECTS');
  expect(position(['c'])).toBe('INTERSECTS');
  expect(position(['a', 'missing'])).toBe('UNAVAILABLE');
  expect(position([])).toBe('UNAVAILABLE');
});
