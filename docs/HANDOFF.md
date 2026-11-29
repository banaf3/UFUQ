# Session handoff

Read this first. Keep it short and current: replace, do not append history (history
belongs in `docs/STATUS.md` and Git). Updated 2026-11-29.

## Current phase

**Phase 5 Stage A Pekan learning-path upgrade, 2026-11-29 (IMP-026).** Keeping all constellation figure lines unmodified and location scoped to UMPSA Pekan (Malaysia):
- Six phases preserve the five report KCs (`KC-01`–`KC-05`); Phase 1 is now completion-only orientation (MySQL migration 2 `phase_completion`, Pause/Resume, Compare another time, unscored predict-and-reveal + *"Which helper is up tonight?"*).
- Both tracing guides emit unbent, horizon-clipped `GUIDE_RAY` extensions (`Banāt Naʿsh` outer bier stars × 5 gaps; `Dhāt al-Kursī` `β Cas → γ Cep` + ⅔ gap, holding `al-Rāʿī` for cultural review), leading with bright anchors first and honest low-pole wording.
- Both helper banks use 5 LST-spaced dark Pekan nights (`1.58–2.22 h` apart; 10 active nights total) with prevalidated paired comparison skies; Phase 6 separates walkthroughs, BKT mastery, and unaided capstone passes across both helper families. All real content remains `REVIEW_REQUIRED` in review preview. [Learning path](LEARNING_PATH.md) · [ExecPlan](../.agent/execplans/phase-05-star-navigation-learning-path.md)

**Phase 4 (2026-11-15) is implemented, pending review.** Later the same day the owner asked
for pointing answers (no multiple choice, IMP-025), no "unreviewed" wording in the learner
screens, a visible sign-in, and demo accounts (admin1, admin2, user1, user2 @ufuq.test,
password 1234567, `npm run db:seed-demo`).

**Phase 4 detail:**
(`PHASE4_LESSONS_ACCOUNTS_PERSISTENCE.md`). It covers:

- lessons with a taught walkthrough (camera flights, traced lines) to al-Jady, True North
  and the Qibla;
- report-based adaptive BKT: lines without names, then no lines;
- the spherical Qibla (292° 07′ at UMPSA Pekan, 15° owner tolerance);
- MySQL 8.4 storage, accounts, the progress dashboard, administrator analytics and the
  system log.

The PSM 2 EV1 rubric map and demo script are in `PSM2_EV1_READINESS.md`.

**Phases 1 and 2 are implemented, pending named review, and Phase 3 (assessments and BKT
adaptation) is implemented on the synthetic fixture, pending approval of the learning
decisions.** No technical exit criterion is open; every remaining gate is a human
approval.

- **Phase 1/2:** the SOFA-derived ScientificProfileV1 route, 2E artifacts, the PyERFA
  comparison, data-driven routes and the R3F lesson
  (`spikes/PHASE1_2E_IMPLEMENTATION_AND_REFERENCE.md`, `PHASE2_VERTICAL_SLICE.md`).
- **Phase 3:** pure BKT, observation semantics, the scaffold policy, server-issued cue
  snapshots, the select-every-member task, `lesson.v2` at `/api/v2`, the opt-in
  development identity, the exact-rational BKT oracle and sensitivity evidence
  (`PHASE3_ASSESSMENT_AND_BKT.md`). The real learning configuration is `NON_ADAPTIVE`
  (explicit no-op decisions) until BKT-001..BKT-005, EDU-002 and IMP-012 are approved.
- **Sky explorer (owner request, 2026-11-02):** the first page is the whole naked-eye
  sky (8,875 Hipparcos stars) with IAU figures, curated Arabic patterns, IAU star names
  (Arabic-origin names with Arabic script), five projections and mouse navigation;
  **Start lesson** is in the top bar and lessons run over the same sky
  (`SKY_EXPLORER.md`, IMP-020). New real artifacts `sky-field-hipparcos1997-v1` and
  `sky-culture-iau-v1` are `REVIEW_REQUIRED`.

- **Arabic sky culture (owner request, 2026-11-05):** the explorer now teaches only the
  anwāʾ sky (`ARABIC_SKY_CULTURE.md`, IMP-021, contract `sky.v2`).
  - 114 figures and 123 star names, in Arabic with the transliteration under them.
  - Cited notes from Ibn Qutayba, al-Marzūqī and Ibn ʿĀṣim, and recorded identification
    conflicts.
  - Lines are the compilation's, reproduced unmodified with attribution (IMP-022). Names
    and lines are blue, names are in Tajawal with a plain-letter transliteration
    (`UFUQ_PLAIN_V1`), and figure cards open from labels.
  - Cards show an `about` paragraph and References only. There is no reviewer status,
    position or region-only text.
  - The IAU figures are removed; IAU names remain only as origin information.
  - 28 navigation relationships are recorded for the tutorials
    (`references/syntheses/anwa-navigation-relationships.md`), and general knowledge for
    the lessons is in `references/syntheses/anwa-general-knowledge.md`.
  - The new artifact `sky-culture-arabic-anwa-v1` is `REVIEW_REQUIRED`.

Readiness: scaffolding YES; vertical slice and adaptive tutoring implemented but NOT
validated (approvals pending); participant study NO; deployment NO.

## How to run it

| Purpose | Command |
| --- | --- |
| Local MySQL (once, then automatic in the preview) | `npm run db:local -- init`; also `start`, `stop`, `status` (shows the data folder), `url`, `repair` (access denied with `ufuq-dev.json`), `move-home` (from your own terminal) |
| Integration suite (real MySQL) | `UFUQ_TEST_MYSQL_URL=$(node scripts/dev/mysql-local.mjs url test) npm run test:integration` |
| Demo accounts (local only, password 1234567) | `npm run db:seed-demo` (also run by `preview:review`) |
| Create an administrator | `UFUQ_MYSQL_URL=... UFUQ_ADMIN_PASSWORD=... npm run admin:create -- "Name" email` |
| Qibla oracle | `python -I tools/qibla-reference/qibla_reference.py --check`; `python -I -m unittest discover -s tools/qibla-reference/tests` |
| All gates | `npm run check && npm run test && npm run test:reference && npm run evidence:bkt-sensitivity -- --check && npm run build && npm run exports:check && npm run test:e2e` |
| E2E beside a running preview | `UFUQ_E2E_WEB_PORT=4183 UFUQ_E2E_API_PORT=4184 npm run test:e2e` (the runner refuses ports it does not own) |
| Re-acquire sky sources (network) | `node scripts/evidence/acquire-sky-catalogue-v1.mjs` (new evidence directory; then regenerate) |
| Real sky for reviewers (labelled unreviewed) | `npm run preview:review`, open http://127.0.0.1:4173, choose "Review preview" |
| "API server is older than this web app" / HTTP 404 on `/api/v2/sky` | A preview started before a rebuild keeps the old API in memory while Vite serves the new web files. Stop it (Ctrl+C) and run `npm run preview:review` again |
| Regenerate data (needs local raw evidence) | `npm run data:generate` (verify with `-- --check`) |
| Pending approvals | `npm run approvals:status` |
| BKT oracle (uv CPython 3.14.6) | `python -I tools/bkt-reference/bkt_reference.py --check`; `python -I -m unittest discover -s tools/bkt-reference/tests` |
| Astronomy oracle | `tools/astronomy-reference` with uv 0.11.32 at `%USERPROFILE%\.local\uv-0.11.32\uv.exe` |

## Last completed increment (2026-11-29)

Branch `codex/anwa-learning-path` extends the initial `feat/learning-path` increment.
The real-sky regression covers every configured phase/night combination. The browser
journey and the MySQL concurrency test exercise variation and persistence. The next
content step is an Arabic/cultural and educational review of both routes across the
different sky positions, including the nights where a companion is skipped.

- **Local MySQL: two copies of the data folder (found and fixed the same day).** The
  Claude desktop app is a packaged Windows app, and Windows redirects `%LOCALAPPDATA%` for
  everything it starts. Since 2026-11-15, agent sessions had therefore used a private
  second database (`…\Packages\Claude_*\LocalCache\Local\UFUQ\mysql-8.4`) while the owner
  used the real one. Both wanted port 3307, so whichever server ran first refused the
  other side's passwords. That caused the "access denied" and the preview crash of
  2026-11-29.
  - **No owner data was lost.** The real database was checked read-only: 4 accounts, 20
    sessions, 49 attempts. The rollback reported earlier happened only in the agent's copy,
    now renamed `mysql-8.4.agent-copy-2026-11-29` (inside the package folder).
  - The default data folder is now `%USERPROFILE%\.ufuq\mysql-8.4`
    (`scripts/dev/mysql-home.mjs`), which Windows does not redirect. The old folder keeps
    working, with a note, until the owner runs, **from their own terminal**,
    `npm run db:local -- stop` and then `npm run db:local -- move-home`.
  - `stop` and `start` wait for mysqld to exit (pid file), and `repair` resets the users
    from `ufuq-dev.json`.
  - `preview:review` now checks ports 4173/4174 first, stops with a hint when the database
    refuses it, and stops the web server if the API exits.
- **Housekeeping:** the stray untracked copy of the ufuq-reference skill in the canonical skills folder (a
  Codex-worded duplicate of the Claude-only skill) was moved to
  `local-reference/.workbench/moved-2026-11-29-agents-skill-ufuq-reference/`, so the
  wrapper test passes. Python bytecode caches are now ignored.

## Earlier increment (2026-11-15)

Branch `feat/navigation-lessons-bkt-accounts` (owner request: lessons, report BKT, Qibla,
PSM 2 EV1 readiness). See `PHASE4_LESSONS_ACCOUNTS_PERSISTENCE.md` for the full record,
`IMPLEMENTATION_DECISIONS.md` IMP-012/014/015/016/017/023/024 for the decisions, and
`.agent/execplans/phase-04-navigation-lessons-accounts.md` for the plan.

Earlier the same day, on `main`: the five-star Cassiopeia figure was renamed Dhāt
al-Kursī with teaching lines, and al-Nāqa and its parts were removed (owner requests).

## Earlier increment (2026-11-05)

**Latest (owner request): the five-star Cassiopeia figure is now named Dhāt al-Kursī (ذات الكرسي).**
al-Kaff al-Khaḍīb stays as its alternative name. The change covers the sky figure, its card, the pattern record
and the route text; ids (`anwa-al-kaff-al-khadib`, `route-kaff-to-jady-to-north`) are unchanged. Source: al-Ṣūfī,
*Ṣuwar al-Kawākib* (Arabic Wikisource transcription of the Library of Congress scan), added as `AL-SUFI-KAWAKIB`.
It describes a thirteen-star seated woman, so the five-star membership is recorded as a conflict. al-Nāqa was kept.
Needs Arabic/cultural review; the quote is not yet checked against a page image.

Branch `feat/anwa-names-and-card-navigation` (IMP-022) answered the owner's next review:

- figure names centred in their figures when the middle is their own;
- only guidance and bright figures named in wide views;
- al-Jady in bold, from the new cited `guidanceTarget` curation field (contract
  `sky.v2` gains `guidance` and `guidanceTarget`);
- names clear of the compass letters;
- cards with English letters first and References on request;
- links inside a card zoom to their target, with "← Back" to the previous card and view.

Before that, branch `fix/steady-sky-names` (IMP-022, steady names) answered the owner's report that
names moved on selection and seemed to lag. Placement now remembers each name between
frames (`apps/web/src/sky/label-placement.ts`, after MapLibre GL JS):

- names fade in and out, and cross-fade when they must move;
- a name leaving the screen scrolls away with the sky.

On the real sky, name jumps fell:

| Scenario | Before | After |
| --- | --- | --- |
| 120° pan | 155 | 11 |
| Zoom from 110° to 40° | 74 | 0 |
| Selecting figures | 10 | 0 |

Before that, branch `fix/anwa-name-placement` (IMP-022, name placement) answered the
owner's next review:

- al-Jawzāʾ's name was hidden by al-Haqʿa's; a name that collides now moves to the
  mirror place across its anchor, then beside it, then along the figure's lines;
- figure names sit on their own lines, not at the centre of their stars (al-Thurayyā
  al-Ṣūra no longer lands on al-Ḥamal);
- compact figures (al-Thurayyā, al-Haqʿa) are placed first;
- names inside a larger figure use the star-name size, in a slightly darker blue;
- the owner's own colour and size edits (figure names rgb 159, 194, 241 at 16 px, grey
  star names) are kept.

Before that, branch `feat/anwa-compilation-lines-and-cards` (IMP-022) answered the owner's review of
the anwāʾ sky:

- the compilation's lines, unmodified with attribution, replace `UFUQ_TREE_V1`;
- learner cards: an `about` paragraph and References only;
- plain-letter transliteration, the Tajawal font, and blue names and lines that stop
  short of the stars;
- a second reading pass (34 compilation-only names confirmed, no search-only record
  left) and `references/syntheses/anwa-general-knowledge.md` for the lessons.

The authoring scripts `about-anwa.mjs` and `apply-about-and-lines.mjs` are private, in
`local-reference/cultural-astronomy/derived/research-notes/anwa-authoring-2026-11-05/`.

Before that, branch `feat/anwa-sky-culture` added the Arabic sky culture:

- the curation `data/curation/sky-culture/arabic-anwa.v1.json`;
- the generator `tools/catalogue/src/generate/arabic-sky.ts` and its tests;
- `sky.v2` in the contracts, API and web;
- the new star and figure cards;
- the docs `ARABIC_SKY_CULTURE.md` and the relationship synthesis.

The private research notes and authoring scripts are in
`local-reference/cultural-astronomy/derived/research-notes/`.

Earlier (2026-11-02):

Branch `feat/sky-explorer` was merged into `main`. It added the sky explorer: sky source
acquisition and artifacts, `SkyDisplayPolicyV1`, `/api/v2/sky`, the R3F planetarium
renderer and explorer page, and lessons over the full sky (`SKY_EXPLORER.md`). Before
that, `feat/phase-03-assessment-bkt` added Phase 3.

## Next justified step

- **Owner, before PSM 2 EV1:** run `npm run db:local -- init` once (already done on
  this computer), create your administrator with `npm run admin:create`, then follow
  the demo script in `PSM2_EV1_READINESS.md`.
- **Agent, no approval needed to start:**
  - replay of matching retries (IMP-015 request fingerprints);
  - local caching of an answer when the API is unreachable (UC-103 E1);
  - NFR-1 frame-rate and picking-latency measurements;
  - the pre-test, post-test and SUS instruments, which need BKT-005 approval first.

0. **Arabic sky and lessons (agent, no approval needed to start):**
   - turn `anwa-general-knowledge.md` (GK-01..GK-15) into proposed lesson-content
     records, introduction first (al-Jady stays north and why), for educational review;
   - turn the cited Cassiopeia-to-al-Jady chain (§174–178, Ibn ʿĀṣim L4602-4612) into
     proposed `GuidanceRelationship` steps for the Phase 2 route;
   - look for sources for the 18 remaining `COMPILATION_ONLY` records (al-Bīrūnī,
     al-Ṣūfī, Ibn Mājid via Ferrand; see `ARABIC_SKY_CULTURE.md`, "Further sources");
   - optionally acquire HIP 102727 and 102775 into the display field so al-Qidr's ring
     is complete.

1. **Owner actions (critical: they unlock real learner use):**
   - name the astronomy/data, Arabic/cultural and educational reviewers;
   - record approvals (`data/approvals/README.md`);
   - decide BKT-001..BKT-005 and EDU-002 (`PHASE3_ASSESSMENT_AND_BKT.md`, "What a
     reviewer approves");
   - approve a learner direction tolerance (IMP-012).
2. **Agent, no approval needed to start:** Phase 4 (persistence and authentication).
   First freeze the exact MySQL/InnoDB profile (IMP-015); the migrations, idempotent
   attempt transaction, retry reconciliation and the integration suite follow. Account
   policy (IMP-017) stays unresolved, so only ports and the development identity remain.
3. **Later:** AST-006 tolerances and NOVAS validation; IERS redistribution terms before
   deployment; Qibla (KC-05) after the Qibla geodesy decisions.

## Open owner actions

- **New (2026-11-15):**
  - review the report-based learning configuration and the implementer's readings
    (IMP-014: levels, "repeated" as two, restore rule);
  - approve the Kaaba coordinate and the spherical model with the Ilm al-Falak reviewer
    (IMP-023, AST-005);
  - confirm the provisional account policy (IMP-017: 5 failures and 15 minutes, 8-hour
    sessions);
  - educational review of the walkthrough texts (IMP-024).
- **Test data:** the local database holds the test learners created while checking this
  increment (emails ending in `@example.test`). They are test data only.

- **Arabic sky review:**
  - cultural, Arabic-language, identification and educational review of
    `sky-culture-arabic-anwa-v1`;
  - decide the recorded conflicts (al-Ṭarf, the two forearms, al-Zirr/al-Maysān,
    Ḥaḍār/al-Wazn, Kabid al-Asad, al-Nājidh);
  - check the vocalization of al-Hulba, al-Laʿṭ and al-Maʿqil;
  - confirm the licence reading for showing the compilation's lines unmodified
    (IMP-022), or ask Khalid al-Ajaji for permission (which would also allow completing
    al-Qidr);
  - review every card paragraph and the lesson background (`anwa-general-knowledge.md`).
- **Codex and the report skill:** if Codex needs the report skill, decide whether
  `ufuq-reference` becomes a canonical shared skill (moved copy in
  `local-reference/.workbench/`); today it is Claude-only by design.
- **Sky explorer reviews:** `sky-field-hipparcos1997-v1` and `sky-culture-iau-v1`; an
  atmosphere decision (refraction, extinction) before any near-horizon "as seen" claim;
  sourced Arabic figures (for example the anwāʾ lunar mansions) for the curated layer.

- **Reviews:** approval records for `route-stars-hipparcos1997-v1`,
  `leap-seconds-iers-v1`, `eop-bulletinb-453-461-v1` (per field),
  `observer-umpsa-pekan-v1`, `time-domain-profile-v1`, `lesson-content-v1` and
  `learning-configuration-v1`, plus the content records listed by
  `npm run approvals:status`.
- **Learning decisions:** BKT-001 (assisted evidence and response handling), BKT-002
  (parameters), BKT-003 (threshold and independent confirmation), BKT-004 (scaffold rules
  and cues, including whether the accessible star list counts as a cue), BKT-005
  (evaluation sessions), EDU-002 (the proposed step-to-KC mapping).
- **IMP-012:** the learner tolerance for the True North step.
- **Deployment (later):** IERS terms for redistributing Bulletin B values.
- **Optional:** a surveyed Faculty coordinate; `SSHT-0046_Lo_res.pdf`; Tibbetts 1971 and
  Kunitzsch & Smart 2006; the full texts of Corbett & Anderson 1995 and Baker et al. 2008
  to verify the 0.95 criterion and the degeneracy bounds; Khalid al-Ajaji on the
  *Arabic (Ancient)* figures.
- **Housekeeping:** delete merged branches. The permission system blocks the agent.
