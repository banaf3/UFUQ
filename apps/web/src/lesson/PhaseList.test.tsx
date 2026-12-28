import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { LearningPhaseV2 } from '@ufuq/contracts';

import { PhaseList, PhaseRail } from './PhaseList.js';

const phase = (order: number): LearningPhaseV2 =>
  ({
    phaseId: `p${order}`,
    order,
    title: `Title ${order}`,
    goal: `Goal ${order}`,
    ringSkillIds: [],
    scenarioIds: ['s'],
  }) as unknown as LearningPhaseV2;

const markup = (completed: readonly string[], currentPhaseId: string | null = null) =>
  renderToStaticMarkup(
    <PhaseList
      phases={[phase(2), phase(1), phase(3)]}
      currentPhaseId={currentPhaseId}
      busy={false}
      rings={{ records: new Map(), completedPhaseIds: new Set(completed), labels: {}, note: null }}
      onStartPhase={() => undefined}
    />,
  );

describe('the list of phases', () => {
  it('names each phase, its number and its state in words, in order', () => {
    const labels = [...markup(['p1']).matchAll(/aria-label="(Phase [^"]+)"/g)].map((m) => m[1]);
    expect(labels).toEqual([
      'Phase 1: Title 1, finished',
      'Phase 2: Title 2, next',
      'Phase 3: Title 3, not started',
    ]);
  });

  it('shows shared mastery once and reserves progress for the phase actually tried', () => {
    const phases = [1, 2, 3].map(
      (order) => ({ ...phase(order), ringSkillIds: ['KC-03'] }) as LearningPhaseV2,
    );
    const html = renderToStaticMarkup(
      <PhaseList
        phases={phases}
        busy={false}
        rings={{
          records: new Map([['KC-03', { finished: true, mastered: true }]]),
          completedPhaseIds: new Set(['p1']),
          inProgressPhaseIds: new Set(['p2']),
          labels: { 'KC-03': 'Find al-Jady' },
          note: null,
        }}
        onStartPhase={() => undefined}
      />,
    );
    expect(html.match(/phase-check/g)).toHaveLength(1);
    expect(html).toContain('Phase 2: Title 2, in progress');
    expect(html).toContain('Continue');
    expect(html).toContain('Phase 3: Title 3, not started');
    expect(html.match(/Find al-Jady/g)).toHaveLength(1);
    expect(html).toContain('Mastered');
  });

  it('opens only the next phase, or the phase being learned', () => {
    expect(markup(['p1'])).toContain('Goal 2');
    expect(markup(['p1'])).not.toContain('Goal 1');
    expect(markup(['p1'], 'p3')).toContain('Goal 3');
    expect(markup(['p1'], 'p3')).not.toContain('Goal 2');
  });

  it('shows a circle for every phase, with a check once it is done', () => {
    const html = markup(['p1']);
    expect(html.match(/class="phase-circle/g)).toHaveLength(3);
    expect(html.match(/class="phase-check"/g)).toHaveLength(1);
  });

  it('keeps the completed rail independent of skill mastery', () => {
    const skills = { ...phase(1), ringSkillIds: ['KC-01', 'KC-03'] } as LearningPhaseV2;
    const state = (second: boolean) =>
      renderToStaticMarkup(
        <PhaseRail
          phases={[skills]}
          rings={{
            records: new Map([
              ['KC-01', { finished: true, mastered: true }],
              ['KC-03', { finished: true, mastered: second }],
            ]),
            completedPhaseIds: new Set(['p1']),
            labels: {},
            note: null,
          }}
          onOpen={() => undefined}
        />,
      );
    expect(state(false)).toContain('Phase 1: Title 1, finished');
    expect(state(true)).toContain('Phase 1: Title 1, finished');
  });
});
