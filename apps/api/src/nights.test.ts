/** Cities, live skies and random teaching nights (IMP-029, owner request 2026-12-27). */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { SkyViewV2, WalkthroughV2 } from '@ufuq/contracts';

import { createApp, defaultDataDirectory } from './app.js';

const V2 = 'lesson.v2';

describe('teaching nights', () => {
  // The reviewer preview loads only with the local IERS Bulletin B extract.
  const realAvailable = existsSync(
    join(defaultDataDirectory(), 'local-only', 'eop-bulletinb-453-461-v1.json'),
  );
  const preview = createApp({ enableDevelopmentIdentity: true, enableReviewPreview: true });
  const realWalk = (scenarioId: string, phaseId: string) =>
    request(preview).post('/api/v2/walkthroughs').send({
      contractVersion: V2,
      datasetId: 'profile-v1-umpsa-pekan',
      executionScope: 'REVIEW_PREVIEW',
      scenarioId,
      phaseId,
    });

  const night = (change: Record<string, unknown> = {}) =>
    request(preview)
      .post('/api/v2/nights')
      .send({
        contractVersion: V2,
        datasetId: 'profile-v1-umpsa-pekan',
        executionScope: 'REVIEW_PREVIEW',
        placeId: 'riyadh',
        when: 'RANDOM',
        ...change,
      });

  it.skipIf(!realAvailable)(
    'offers cities with a live sky or a random dark night, and no date to choose',
    async () => {
      const list = await request(preview).get('/api/v2/datasets');
      const dataset = (list.body as import('@ufuq/contracts').DatasetListResponseV2).datasets.find(
        (d) => d.datasetId === 'profile-v1-umpsa-pekan',
      )!;
      const places = dataset.places ?? [];
      expect(places[0]?.placeId).toBe('pekan');
      expect(places.length).toBeGreaterThan(20);

      const live = await night({ when: 'LIVE' });
      expect(live.status).toBe(201);
      expect(Math.abs(Date.parse(live.body.utc) - Date.now())).toBeLessThan(60_000);

      const random = await night({ phaseId: 'phase-2-banat-nash' });
      expect(random.status).toBe(201);
      expect(random.body).toMatchObject({ light: 'NIGHT', ready: true, placeId: 'riyadh' });
      // The issued night teaches the phase it was drawn for, with its figure up.
      const walk = await realWalk(random.body.scenarioId, 'phase-2-banat-nash');
      expect(walk.status, walk.body.detail).toBe(201);
      const taught = walk.body as WalkthroughV2;
      const heights = new Map(taught.stars.map((star) => [star.handle, star.enu[2]]));
      for (const handle of taught.frames[0]!.focusHandles)
        expect(heights.get(handle)).toBeGreaterThan(0);

      expect((await night({ placeId: 'atlantis' })).status).toBe(404);
      expect((await night({ when: '2026-01-01' })).status).toBe(400);
      expect((await night({ utc: '2026-01-01T00:00:00Z' })).status).toBe(400);
      // The strict scientific scope never runs on the teaching sky.
      expect((await night({ executionScope: 'SCIENTIFIC_PROFILE_V1' })).body.error).toBe(
        'NOT_SCIENTIFICALLY_APPROVED',
      );
    },
    30_000,
  );

  it.skipIf(!realAvailable)(
    'agrees with the strict profile to far less than the eye can see',
    async () => {
      const view = async (scenarioId: string) =>
        (
          await request(preview).get('/api/v2/sky').query({
            datasetId: 'profile-v1-umpsa-pekan',
            executionScope: 'REVIEW_PREVIEW',
            scenarioId,
          })
        ).body as SkyViewV2;
      const strict = await view('scenario-2025-12-15-evening');
      const teaching = await view(`sky.pekan.${strict.utc.replace(/[-:]/g, '')}`);
      const at = new Map(
        teaching.stars.ids.map((id, i) => [id, teaching.stars.enu.slice(i * 3, i * 3 + 3)]),
      );
      let widest = 0;
      let compared = 0;
      strict.stars.ids.forEach((id, i) => {
        const other = at.get(id);
        if (!other) return;
        compared += 1;
        const [e, n, u] = strict.stars.enu.slice(i * 3, i * 3 + 3) as [number, number, number];
        widest = Math.max(
          widest,
          Math.hypot(e - (other[0] as number), n - (other[1] as number), u - (other[2] as number)),
        );
      });
      expect(compared).toBeGreaterThan(5000);
      expect(widest * (180 / Math.PI) * 3600).toBeLessThan(20); // arcseconds
    },
  );

  it.skipIf(!realAvailable)(
    'tells every city its Qibla by halves and keeps the orange-star rule true there',
    async () => {
      const list = await request(preview).get('/api/v2/datasets');
      const dataset = (list.body as import('@ufuq/contracts').DatasetListResponseV2).datasets.find(
        (d) => d.datasetId === 'profile-v1-umpsa-pekan',
      )!;
      for (const { placeId } of dataset.places ?? []) {
        const issued = await night({ placeId, phaseId: 'phase-5-qibla' });
        expect(issued.status, placeId).toBe(201);
        const qibla = (await realWalk(issued.body.scenarioId, 'phase-5-qibla'))
          .body as WalkthroughV2;
        const north = (await realWalk(issued.body.scenarioId, 'phase-4-true-north'))
          .body as WalkthroughV2;
        const text = [...qibla.frames, ...north.frames].map((f) => f.instruction).join(' ');
        expect(text, placeId).not.toMatch(/°|degree|\{\w+\}|fist|finger/);
        const pose = (id: string) => north.frames.find((f) => f.frameId === id)?.instruction;
        expect(pose('frame-nazm-east'), placeId).toMatch(/orange star is to the left of the row/);
        // Every step that says where the Qibla is names the city it is true for.
        for (const id of ['frame-qibla-sides', 'frame-qibla-halves']) {
          const step = qibla.frames.find((f) => f.frameId === id);
          if (step) expect(step.instruction, placeId).toContain(qibla.observerLabel);
        }
        // The moving steps run from rising to setting, never past them, where the stars rise.
        for (const id of ['frame-nazm-moving', 'frame-shamarikh-moving', 'frame-suhayl-moving']) {
          const step = north.frames.find((f) => f.frameId === id);
          if (id === 'frame-nazm-moving') expect(step, placeId).toBeDefined();
          if (!step) continue;
          expect(step.motion?.kind).toBe('FIGURE_ACROSS');
          const swept = (step.motion?.endTurnRadians ?? 0) - (step.startTurnRadians ?? 0);
          expect(swept, `${placeId} ${id}`).toBeGreaterThan(0);
          expect(swept, `${placeId} ${id}`).toBeLessThan(Math.PI * 1.05);
          expect(step.overlays.some((o) => o.kind === 'DAILY_PATH')).toBe(true);
        }
        // The words place east and west where the line below the row really ends.
        const line = north.frames.find((f) => f.frameId === 'frame-nazm-east')?.focusEnu.at(-1);
        const drift = Math.atan2(line?.[0] as number, line?.[1] as number) * (180 / Math.PI) - 90;
        expect(Math.abs(drift), placeId).toBeLessThan(10);
        expect(pose('frame-nazm-east'), placeId).toContain(
          Math.abs(drift) < 1.5
            ? 'The point straight below the row is east.'
            : `East is a little to the left of the point straight below the row.`,
        );
        // Further north it is seen above the row in the west, but never to its left.
        const west = pose('frame-nazm-west');
        expect(west, placeId).toMatch(/orange star is (to the right of|above) the row/);
        expect(west, placeId).not.toMatch(/orange star is[^.]*left[^.]* and the blue-white/);
      }
    },
    90_000,
  );
});
