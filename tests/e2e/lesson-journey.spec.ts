// Browser evidence on the visibly synthetic technical fixture: complete journeys using
// only keyboard/accessible controls, with the server deciding route, targets, correctness
// and the issued support level (Phase 2 slice, adaptive since Phase 3).
import { expect, test, type Page } from '@playwright/test';

import type { WalkthroughV2 } from '@ufuq/contracts';

/**
 * From the sky explorer: pick the synthetic scenario, wait for its sky, start the lesson,
 * then skip the taught walkthrough to the assessment.
 */
async function startSyntheticLesson(page: Page, scenarioLabel: string, utc: string) {
  await openWalkthrough(page, scenarioLabel, utc);
  await page.getByRole('button', { name: 'Skip to the assessment' }).click();
}

async function openWalkthrough(page: Page, scenarioLabel: string, utc: string) {
  await expect(page.getByLabel('Data')).toHaveValue(
    'synthetic-technical|SYNTHETIC_TECHNICAL_FIXTURE',
    {
      timeout: 20_000,
    },
  );
  await page.getByLabel('Scenario').selectOption({ label: scenarioLabel });
  await expect(page.locator('.sky-notice summary')).toContainText(utc);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await expect(page.getByText('Learn the route')).toBeVisible();
}

function starButtons(page: Page) {
  return page.locator('.star-list').getByRole('listitem').getByRole('button');
}

interface View {
  az: number;
  alt: number;
}
async function initialAim(page: Page): Promise<View> {
  const text = await page.getByText(/Circle at azimuth/).innerText();
  const match = /azimuth (\d+)° · altitude (-?\d+)°/.exec(text);
  if (!match) throw new Error(`Unknown pointing readout: ${text}`);
  return { az: Number(match[1]), alt: Number(match[2]) };
}

async function startPhaseOne(page: Page) {
  await page
    .getByRole('navigation', { name: 'Learning path' })
    .getByRole('button', { name: /^Phase 1:/ })
    .click();
  await page.getByRole('button', { name: 'Skip to the assessment' }).click();
}

/** East-north-up direction to the azimuth and altitude (degrees) of the circle's place. */
function place(enu: readonly number[]): View {
  const [e, n, u] = enu as [number, number, number];
  return {
    az: ((Math.atan2(e, n) * 180) / Math.PI + 360) % 360,
    alt: (Math.asin(u) * 180) / Math.PI,
  };
}

/**
 * Moves the circle with the keyboard: each arrow press turns the view 2 degrees. The
 * circle's radius is 4% of the 100 degree field, i.e. 4 degrees, so 2 degree steps are fine.
 */
async function moveCircleTo(page: Page, from: View, to: View): Promise<View> {
  const sky = page.getByRole('application');
  await sky.focus();
  const turn = (((to.az - from.az + 540) % 360) - 180) / 2;
  const tilt = (to.alt - from.alt) / 2;
  const azimuthSteps = Math.round(turn);
  const altitudeSteps = Math.round(tilt);
  // Deliver long turns in one browser call so repeated arrow inputs can share a render frame.
  await sky.evaluate(
    (stage, { azimuthSteps, altitudeSteps }) => {
      const browser = stage.ownerDocument.defaultView;
      if (!browser) throw new Error('The sky is outside the browser window.');
      for (const [key, steps] of [
        [azimuthSteps < 0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(azimuthSteps)],
        [altitudeSteps < 0 ? 'ArrowDown' : 'ArrowUp', Math.abs(altitudeSteps)],
      ] as const) {
        for (let i = 0; i < steps; i += 1)
          stage.dispatchEvent(
            new browser.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
          );
      }
    },
    { azimuthSteps, altitudeSteps },
  );
  return {
    az: from.az + azimuthSteps * 2,
    alt: from.alt + altitudeSteps * 2,
  };
}

/** A correct answer waits for the learner: the result card has a Next button. */
async function next(page: Page, label = 'Next') {
  // Exact: a phase button's label may say a skill is "finished".
  await page.getByRole('button', { name: label, exact: true }).click();
}

async function confirmCircle(page: Page) {
  await page.getByRole('button', { name: 'Confirm: the circle is on it' }).click();
}

/** What the API sent for the current lesson: star directions and the revealed answer stars. */
function watchLesson(page: Page) {
  const seen = {
    stars: new Map<string, readonly number[]>(),
    helper: null as readonly number[] | null,
    target: null as readonly number[] | null,
  };
  const outlineMember = (overlays: { kind: string; memberHandles?: string[] }[]) =>
    overlays.find((o) => o.kind === 'PATTERN_OUTLINE')?.memberHandles?.[0];
  page.on('response', (response) => {
    if (!response.url().includes('/api/v2/lessons')) return;
    void response
      .json()
      .then((body) => {
        for (const star of body.stars ?? []) seen.stars.set(star.handle, star.enu);
        const steps = [body.currentStep, body.nextStep].filter(Boolean);
        for (const step of steps) {
          const member = outlineMember(step.overlays);
          if (member && seen.stars.has(member) && !seen.helper)
            seen.helper = seen.stars.get(member) ?? null;
          const arc = step.overlays.find((o: { kind: string }) => o.kind === 'GUIDE_ARC');
          const last = arc?.handles?.at(-1);
          if (last && seen.stars.has(last) && !seen.target)
            seen.target = seen.stars.get(last) ?? null;
        }
      })
      .catch(() => undefined);
  });
  return seen;
}

/** From True North, 35 two-degree turns to the west face the synthetic destination (about 290.6 degrees). */
async function faceQiblaAndConfirm(page: Page, from: View) {
  await moveCircleTo(page, from, { az: 290, alt: from.alt });
  await page.getByRole('button', { name: 'Confirm: I am facing the Qibla' }).click();
}

async function faceNorthAndConfirm(page: Page, from: View): Promise<View> {
  await expect(page.getByText(/Facing \d+°/)).toHaveCount(0);
  const at = await moveCircleTo(page, from, { az: 0, alt: from.alt });
  await page.getByRole('button', { name: 'Confirm: I am facing True North' }).click();
  return at;
}

test('adaptive synthetic lesson: guided first, then a skill answered correctly is asked without help', async ({
  page,
}) => {
  // Without the camera's flight the view is at rest as soon as the answer is shown.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const seen = watchLesson(page);
  await startPhaseOne(page);
  await expect(page.getByRole('heading', { name: 'Synthetic route A' })).toBeVisible();
  await expect(page.getByRole('note').first()).toContainText('SYNTHETIC TECHNICAL FIXTURE');
  await expect(page.getByText('Step 1 of 4')).toBeVisible();
  await expect(page.getByTestId('support-level')).toContainText('Guided');
  await expect(page.getByText('Hint: Synthetic zigzag of five stars.')).toBeVisible();

  // Step 1: put the circle on the helper. Empty sky first: the answer is checked by place.
  await expect(page.getByRole('button', { name: /Star d/ })).toHaveCount(0); // no list to pick from
  const empty = await moveCircleTo(page, await initialAim(page), { az: 90, alt: 12 });
  await confirmCircle(page);
  await expect(page.getByLabel('Feedback')).toContainText('Try again');
  await expect.poll(() => seen.helper).not.toBeNull();
  await moveCircleTo(page, empty, place(seen.helper as number[]));
  await confirmCircle(page);
  await expect(page.getByLabel('Feedback')).toContainText('Correct');
  // A figure is lit as a whole; no star of it is singled out.
  await expect(page.getByLabel('Feedback')).not.toContainText('The gold ring marks the star');
  await expect(page.getByText('Step 1 of 4')).toBeVisible(); // waits for Next
  // The view turns to show the whole figure that was found, so its place is read again.
  let at = await initialAim(page);
  await next(page);
  await expect(page.getByText('Step 2 of 4')).toBeVisible();
  await expect(page.getByLabel('Feedback')).toContainText('Synthetic guide line.');

  // Step 2: the target star near the pole, found by moving the circle to it.
  await expect.poll(() => seen.target).not.toBeNull();
  await moveCircleTo(page, at, place(seen.target as number[]));
  await confirmCircle(page);
  await expect(page.getByLabel('Feedback')).toContainText('The gold ring marks the star');
  at = await initialAim(page);
  await next(page);
  await expect(page.getByText('Step 3 of 4')).toBeVisible();

  // Step 3: graded only because the synthetic fixture carries a synthetic tolerance.
  at = await faceNorthAndConfirm(page, at);
  await expect(page.getByLabel('Feedback')).toContainText('You are facing True North');
  await expect(page.getByLabel('Feedback')).not.toContainText('degrees');
  await next(page);
  await expect(page.getByText('Step 4 of 4')).toBeVisible();
  // The Qibla step shows four unnamed lines, and no letters or degrees (IMP-033).
  await expect(page.getByText(/The four lines stand at the four main directions/)).toBeVisible();
  await expect(page.getByText(/Facing \d+°/)).toHaveCount(0);

  // Step 4: the Qibla, computed for the observer and graded by the same synthetic tolerance.
  await faceQiblaAndConfirm(page, at);
  await expect(page.getByLabel('Feedback')).toContainText('You are facing the Qibla');
  await next(page, 'Finish');
  await expect(page.getByRole('heading', { name: 'Lesson complete' })).toBeVisible();
  await expect(page.locator('.round-list li')).toHaveCount(4);
  await expect(page.locator('.round-list li').first()).toContainText(
    'Correct after more than one try',
  );
  await expect(page.locator('.round-list li').nth(1)).toContainText('Correct with help');
  await page.getByTestId('model-trace').locator('summary').click();
  await expect(page.getByTestId('model-trace')).toContainText('TRANSITION_ONLY');

  // Lesson 2 for the same development learner: the target star was found on the
  // first try, so it is now asked without help (IMP-032); the missed helper keeps its help.
  await page.getByRole('button', { name: 'Back to the sky' }).click();
  await startPhaseOne(page);
  await expect(page.getByTestId('support-level')).toContainText('Guided');
  await moveCircleTo(page, await initialAim(page), place(seen.helper as number[]));
  await confirmCircle(page);
  await next(page);
  await expect(page.getByText('Step 2 of 4')).toBeVisible();
  await expect(page.getByTestId('support-level')).toContainText('From memory');
});

test('synthetic route B: select every member of the helper pattern', async ({ page }) => {
  await page.goto('/');
  await startSyntheticLesson(page, 'Synthetic scenario A (route A)', '2026-11-15T13:00:00Z');
  await expect(page.getByRole('heading', { name: 'Synthetic route B' })).toBeVisible();
  await expect(page.getByText('Select every star of synthetic helper B')).toBeVisible();
  // GUIDED support outlines the pattern (a worked example), which labels its members.
  const members = starButtons(page).filter({ hasText: 'Synthetic helper B' });
  await expect(members).toHaveCount(7);
  for (let i = 0; i < 6; i += 1) await members.nth(i).click();
  await page.getByRole('button', { name: 'Submit selection (6 stars)' }).click();
  await expect(page.getByLabel('Feedback')).toContainText('Try again');
  await members.nth(6).click();
  await page.getByRole('button', { name: 'Submit selection (7 stars)' }).click();
  await next(page);
  await expect(page.getByText('Step 2 of 4')).toBeVisible();
});

test('real ScientificProfileV1 data fails closed until it is approved', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Data')).toHaveValue(/synthetic/, { timeout: 20_000 });
  await page.getByLabel('Data').selectOption('profile-v1-umpsa-pekan|SCIENTIFIC_PROFILE_V1');
  await expect(page.getByRole('alert')).toContainText(
    /NOT_SCIENTIFICALLY_APPROVED|NOT_APPROVED|REQUIRED/,
  );
});

test('the taught walkthrough traces the route frame by frame before the assessment', async ({
  page,
}) => {
  await page.goto('/');
  await openWalkthrough(page, 'Synthetic scenario A (route A)', '2026-11-15T13:00:00Z');
  await expect(page.getByRole('heading', { name: 'Synthetic route A' })).toBeVisible();
  await expect(page.getByText('Step 1 of 5')).toBeVisible();
  await expect(page.getByText('Synthetic helper pattern.')).toBeVisible();
  for (let frame = 2; frame <= 5; frame += 1) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText(`Step ${frame} of 5`)).toBeVisible();
  }
  // The last frame turns from True North to the Qibla and states the bearing.
  await expect(page.getByText(/the Qibla is \d+° \d\d′ clockwise from True North/)).toBeVisible();
  await page.getByRole('button', { name: 'Start the assessment' }).click();
  await expect(page.locator('.lesson-bar .chip')).toContainText('Synthetic scenario B (route B)');
  await expect(page.getByText('Step 1 of 4')).toBeVisible();
  await expect(page.getByTestId('support-level')).toContainText('Guided');
});

test('moving lesson steps play automatically at the reduced-motion speed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/v2/walkthroughs', async (route) => {
    const response = await route.fetch();
    const walkthrough = (await response.json()) as WalkthroughV2;
    // The synthetic route is normally still. Use two turning frames to exercise playback.
    const frames = walkthrough.frames.map((frame, index) =>
      index < 2 ? { ...frame, motion: { kind: 'POLE_TURNING', radiansPerSecond: 0.2 } } : frame,
    );
    await route.fulfill({ response, json: { ...walkthrough, frames } });
  });
  await page.goto('/');
  await openWalkthrough(page, 'Synthetic scenario A (route A)', '2026-11-15T13:00:00Z');

  const pause = page.getByRole('button', { name: 'Pause the sky' });
  const play = page.getByRole('button', { name: 'Let the sky turn' });
  await expect(pause).toBeEnabled();
  await expect(page.getByRole('radio', { name: 'Slow' })).toBeChecked();
  await pause.click();
  await expect(play).toBeEnabled();
  await page.getByRole('button', { name: 'Start the turn again' }).click();
  await expect(pause).toBeEnabled();
  await pause.click();

  await next(page);
  await expect(page.getByText('Step 2 of 5')).toBeVisible();
  await expect(pause).toBeEnabled();
  await next(page);
  await expect(page.getByRole('radiogroup', { name: 'Turning speed' })).toHaveCount(0);
});

test('phone lesson controls stay put when the practice shortcut goes away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.route('**/api/v2/walkthroughs', async (route) => {
    const response = await route.fetch();
    const walkthrough = (await response.json()) as WalkthroughV2;
    await route.fulfill({
      response,
      json: {
        ...walkthrough,
        provenance: { ...walkthrough.provenance, executionScope: 'REVIEW_PREVIEW' },
      },
    });
  });
  await page.goto('/');
  await openWalkthrough(page, 'Synthetic scenario A (route A)', '2026-11-15T13:00:00Z');
  const shortcut = page.getByRole('button', { name: 'Skip to practice' });
  const forward = page.getByRole('button', { name: 'Next', exact: true });
  await expect(shortcut).toBeVisible();
  const before = await forward.boundingBox();
  expect(before).not.toBeNull();
  expect((await shortcut.boundingBox())?.y).toBeLessThan(before!.y);
  await forward.click();
  await expect(shortcut).toHaveCount(0);
  expect((await forward.boundingBox())?.y).toBeCloseTo(before!.y, 0);
  const previous = page.getByRole('button', { name: 'Previous step' });
  const centred = await previous.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const icon = button.querySelector('svg')!.getBoundingClientRect();
    return Math.hypot(
      box.x + (box.width - icon.width) / 2 - icon.x,
      box.y + (box.height - icon.height) / 2 - icon.y,
    );
  });
  expect(centred).toBeLessThan(1);
});

test('the phase list shows skill rings, opens a phase, stays beside the lesson and offers the next phase', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByLabel('Data')).toHaveValue(/synthetic/, { timeout: 20_000 });
  const path = page.getByRole('navigation', { name: 'Learning path' });
  await expect(path.getByRole('button', { name: /^Phase 1: Synthetic phase 1/ })).toBeVisible();
  await expect(path.getByRole('button', { name: /^Phase 2: Synthetic phase 2/ })).toBeVisible();
  // Each phase has a ring with one segment per skill it assesses, and no percentages.
  await expect(path.locator('.phase-ring text')).toHaveText(['1', '2']);
  await expect(path.locator('.phase').nth(0).locator('.ring-seg')).toHaveCount(4);
  await expect(path.locator('.phase').nth(1).locator('.ring-seg')).toHaveCount(5);
  await expect(path.locator('.ring-seg.seg-not-yet')).toHaveCount(9);
  // Each skill is named under its phase, in ring order.
  await expect(path.locator('.phase-skill', { hasText: 'Synthetic skill 5' })).toHaveCount(2);
  await expect(path.locator('.phase').nth(0).locator('.phase-skill')).toHaveText([
    'Synthetic skill 2',
    'Synthetic skill 3',
    'Synthetic skill 4',
    'Synthetic skill 5',
  ]);
  await expect(path.getByText('Mastered', { exact: true })).toBeVisible();
  await expect(path.getByText(/%/)).toHaveCount(0);
  await path.getByRole('button', { name: /^Phase 1:/ }).click();
  await expect(page.getByText('Learn the route')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Synthetic route A' })).toBeVisible();
  await expect(page.locator('.lesson-bar .chip')).toHaveText('Synthetic scenario A (route A)');

  // While learning, the list marks the current phase, can be hidden, and offers the next one.
  const beside = page.getByRole('navigation', { name: 'Learning path' });
  await expect(
    beside.getByRole('button', { name: /^Phase 1: Synthetic phase 1 \(current\)\./ }),
  ).toBeVisible();
  await beside.getByRole('button', { name: 'Phases ‹' }).click();
  await expect(beside.locator('.phase')).toHaveCount(0);
  await beside.getByRole('button', { name: 'Phases ›' }).click();
  await beside.getByRole('button', { name: /^Next phase: Synthetic phase 2/ }).click();
  await expect(
    beside.getByRole('button', { name: /^Phase 2: Synthetic phase 2 \(current\)\./ }),
  ).toBeVisible();
  await expect(page.getByText('Step 1 of', { exact: false })).toBeVisible();
});
