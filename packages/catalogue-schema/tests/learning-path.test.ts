import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { type LessonContentPayload, validateLessonContent } from '../src/content/index.js';

const root = join(import.meta.dirname, '..', '..', '..');
const synthetic = JSON.parse(
  readFileSync(
    join(root, 'data', 'generated', 'synthetic', 'synthetic-lesson-content-v1.json'),
    'utf8',
  ),
).payload as LessonContentPayload;
const stars = new Set([
  ...synthetic.patterns.flatMap((p) => p.memberStarIds),
  ...synthetic.routes.flatMap((r) => r.requiredStarIds),
]);
const check = (content: LessonContentPayload) => validateLessonContent(content, stars, null);
type Phase = LessonContentPayload['learningPath'][number];

describe('learning path validation (docs/LEARNING_PATH.md)', () => {
  it('accepts the synthetic path', () => {
    expect(check(synthetic)).toEqual([]);
  });

  it('refuses unknown routes, scenarios and skills, gaps in order and empty phases', () => {
    const [first, second] = synthetic.learningPath as [Phase, Phase];
    const errors = check({
      ...synthetic,
      learningPath: [
        { ...first, routeIds: ['route-none'], scenarioIds: ['scenario-none'] },
        { ...second, order: 3, ringSkillIds: ['KC-99' as never] },
        { ...first, order: 3, routeIds: [], scenarioIds: [], ringSkillIds: [] },
      ],
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'Duplicate learning phase identifiers.',
        'synthetic-phase-1 names an unknown route route-none.',
        'synthetic-phase-1 names an unknown scenario scenario-none.',
        'synthetic-phase-2 is out of order (expected 2).',
        'synthetic-phase-2 names an unknown skill KC-99.',
        'synthetic-phase-1 has no route.',
        'synthetic-phase-1 has no scenario.',
        'synthetic-phase-1 has no ring skill.',
      ]),
    );
  });

  it('keeps each ring to exactly the skills its routes assess, each with a name', () => {
    const [first, second] = synthetic.learningPath as [Phase, Phase];
    const errors = check({
      ...synthetic,
      learningPath: [{ ...first, ringSkillIds: ['KC-02', 'KC-03', 'KC-04'] }, second],
      skillLabels: { ...synthetic.skillLabels, 'KC-01': ' ' },
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'synthetic-phase-1 ring skills [KC-02, KC-03, KC-04] differ from the skills its routes assess [KC-02, KC-03, KC-04, KC-05].',
        'synthetic-phase-2 ring skill KC-01 has no skillLabels entry.',
      ]),
    );
  });

  it('refuses a walkthrough placeholder the server cannot fill', () => {
    const [route] = synthetic.routes;
    const frame = route?.walkthrough[0];
    if (!route || !frame) throw new Error('synthetic route without a walkthrough');
    const broken = {
      ...route,
      walkthrough: [
        { ...frame, instruction: 'In {country} the Qibla is {qiblaBearing}.' },
        ...route.walkthrough.slice(1),
      ],
    };
    const errors = check({ ...synthetic, routes: [broken, ...synthetic.routes.slice(1)] });
    expect(errors.some((e) => e.includes('unknown placeholder {country}'))).toBe(true);
    expect(errors.some((e) => e.includes('{qiblaBearing}'))).toBe(false);
  });
});
