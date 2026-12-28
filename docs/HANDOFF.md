# Session handoff

Read this first. Keep it short and current: replace, do not append history (history
belongs in `docs/STATUS.md` and Git). Updated 2026-12-28.

## Current phase

**Phase 5 learner progress.** Each phase has its own completion check. Your skills shows the five shared BKT skills (IMP-037).

**Phase 5 mobile lessons.** The daytime note uses smaller type. The practice shortcut
sits in the lesson text, with Previous and Next in the footer. Star callouts prefer
the left side of their stars. Highlighted stars reserve space so labels stay clear.
The sky toolbar gives Sign in room on one line and gives the date its own row on phones.

**Phase 5 playback.** Moving walkthrough steps play on entry and after switching nights.
Pause is available on each moving step, and restarting plays from the start. Reduced motion
keeps camera changes immediate and defaults to Slow when the learner has no saved speed.

The full-app container and same-origin entry point are prepared for a hosting
trial. See [deployment](DEPLOYMENT.md) for runtime settings and release checks.
The portfolio release is separate and has not changed.

**Phone fixes (IMP-034, 2026-12-28).** After the owner's first try on a phone: stars, lines
and marks shrink in wide views, the note about a replaced night left the sky, the taught
Banāt Naʿsh stays open like the explorer's figure, and the end of a round names which skills
come with and without help. Next: push the branch, which redeploys the hosted app.

**Phase 5, teaching and interface revision (IMP-029 to IMP-033, owner requests 2026-12-27).**
Branch `feature/cities-live-teaching`, merged into `main` on 2026-12-28.
- 27 cities; the sky is live or a random night; no date picker.
- Lesson texts use arms, halves and shares of the sky, never degrees or hand widths. The ground is see-through
  while teaching, taught figures are lit, and answers are shown in the sky.
- The following phase is always one press away. New path, lesson screens and top bar for desktop
  and phone. Developer details appear only on the synthetic fixture.
- Second round (IMP-031): stars only turn westward, steady camera pans or a short fade,
  lines drawn with the stars on the graphics card, city-specific facts name the city,
  Lines/Names/Ground buttons, a plain collapsible phase list, and Reset progress.
- Third round (IMP-032): a skill is mastered only after a correct first try without help, and
  the next question on a skill comes without help. Phases are circles that collapse to a
  narrow column. A figure's lines count as the figure. Al-Naẓm, the cross and Suhayl move
  after their still steps. Heights are shares of the sky, and Qibla steps name the city.
- Fourth round (IMP-033): only the first try at a question changes a skill; an answer also
  moves the earlier skill it builds on when the lesson did not ask for it; four unnamed lines
  in the Qibla question; administrators see only accounts and system analysis. The learning
  configuration is version 4, so skill estimates start again. Database migration 3.
- The report's mastery rule must be updated for IMP-032 and IMP-033, and UC-101 and UC-105 for the administrator. Its Chapter 4 describes the earlier system in several sections (4.4.1 to 4.4.3,
  4.4.11, 4.5.2, 4.6.1, 4.8, 4.9 and UC-104) and must be updated before Chapter 5.
- Still open: Arabic, cultural and educational review of the new texts, and a trial with
  real beginners. Older notes below that mention camera flights, step marks, turning backups, the date
  picker or the left sidebar describe the state before this revision.

**Phase 5 learning path, accurate guides, turning figures and phase skill rings
(IMP-026 through IMP-028).** Six phases at UMPSA Pekan keep the five report skills.
[Learning path](LEARNING_PATH.md)
- Every guide is one straight line from bright stars of this sky culture, checked on the
  Hipparcos rows. Banāt Naʿsh: Merak → Dubhe, 5.3 gaps, 1.9° from al-Jady. Dhāt al-Kursī:
  the two outer strokes meet, then one line runs through γ Cas, ending 0.7° from al-Jady.
  The γ Cephei line and the faint companion landmarks are gone.
- Wherever a figure's place matters the sky turns: each helper (after its guide is shown
  still), al-Naẓm, the Southern Cross and Suhayl. A dotted nightly path marks where the
  star rises, is highest and sets; the text gives the directions and hours up, and guides
  hide at heights where they would mislead. [Turning figures](LEARNING_PATH.md#turning-figures-and-nightly-paths)
- Phase 4 adds backups for a learner facing the wrong way: al-Naẓm → due east or west
  (1.2–4.2°), the cross of al-Shamārīkh → south (1.4–7.6°), and Suhayl.
- The path stays on the left. Sign in on the MySQL review preview to save
  progress. Only assessments ask questions. Checks mark completed phases,
  rings track shared skills. Review the first unmastered skill after a full pass.
  Review the accepted answer before advancing. A correct answer and mastery
  are separate. Next, review the six phases with beginner tasks and check the
  transfer of the tracing cues to other skies.
  [Phase rings](LEARNING_PATH.md#phase-rings)
- Turning steps have Pause, Restart the sky and a Slow / Normal / Fast speed choice.
- All real content remains `REVIEW_REQUIRED` in review preview.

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

## Last completed increment (2026-11-30)

Branch `feat/phase-skill-rings-turn-speed` (from `main` at the merged turning figures):
the hours label is replaced by a turning-speed choice, and each phase has a segmented skill
ring. BKT was checked end to end (oracle, sensitivity evidence, hand-computed values on the
review preview). Open for the owner (BKT-001): whether a retry after feedback should update
mastery. The owner must restart `npm run preview:review` to see it. The next content step is
still an Arabic/cultural and educational review of the walkthrough texts across the ten
nights.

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
   - (dropped 2026-11-29 by the owner: the faint Cassiopeia-to-al-Jady stepping stones of
     §174–178 are not taught; the walkthroughs use obvious stars only);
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
