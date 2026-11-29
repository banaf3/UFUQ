# Phase 5 Plan (Revision 3): Pekan-First Star-Navigation Learning Path, Low-Pole Honest 3D Tracing & Phased Extensions

**Status:** `STAGE_A_IMPLEMENTED_PENDING_REVIEW` (Stage A Malaysia/Pekan upgrade implemented and verified 2026-11-29; Stage B deferred per owner scope).  
**Prepared:** 2026-11-29 (Revision 3 — reconciled against two independent audits and updated after Stage A implementation).

> **Revision 4 (2026-11-29, owner request) supersedes the tracing and progress parts below.**
> The owner found some lines off and the progress display unwanted. Now every guide is one straight
> line from bright stars of this sky culture. Banāt Naʿsh runs Merak → Dubhe for 5.3 gaps, passing
> 1.9° from al-Jady. Dhāt al-Kursī uses its two outer strokes, which meet behind γ Cas; one line
> then runs through γ Cas and ends 0.7° from al-Jady. The γ Cephei ray and the faint companion
> landmarks are removed. Each helper is shown turning around al-Jady. Phase 4 adds backups for a
> learner facing the wrong way: al-Naẓm → east or west, the al-Shamārīkh cross → south, and
> Suhayl. These Southern Cross and Mintaka checks are therefore in Stage A, drawn from the
> culture's own figures. The phase list shows no rings, scores or capstone states. It is shown
> while learning, can be hidden, and offers the next phase. See docs/LEARNING_PATH.md and IMP-026.

---

## Purpose and user-visible outcome

Deliver a scientifically honest, culturally faithful (`anwāʾ`-framed), and empirically testable upgrade to UFUQ's celestial-navigation learning path in two cleanly separated stages:

- **Stage A (Immediate FYP / Pekan MVP — 6 phases, 5 report KCs):** Teach beginners at UMPSA Pekan (`3.55° N`) to (1) recognise which of the two northern helpers (`Banāt Naʿsh al-Kubrā` or `Dhāt al-Kursī` / `al-Kaff al-Khaḍīb`) is up tonight, (2) follow a **single unbent, horizon-clipped, aiming-error-robust 3D trace** to the **pole point just above the northern horizon** (treating `al-Jady` as confirmation when clear skies permit, since at `2.9–4.2°` altitude it is often dimmed outdoors), (3) estimate True North and turn to the Qibla, and (4) prove transfer across **genuinely rotated skies** with three distinct UI states: walkthrough completion, BKT skill mastery (`KC-01..KC-05`), and unaided capstone passes.
- **Stage B (Post-MVP Extensions — separately gated):** Optional Pekan-visible non-`anwāʾ` checks (Southern Cross `Crux 4.5×` which reaches `23–30°` at Pekan, Mintaka rising due east), validated online random dark-night generation with full durable assessment snapshots (Stage B1), and multi-location sourced `ObserverPreset` sites (Stage B2).

---

## Classification and authority

- **Builds on:** `IMP-004` (server authority), `IMP-012` (15° owner direction tolerance), `IMP-014` (report-based BKT adaptive cues), `IMP-015` (atomic MySQL persistence), `IMP-018` (data-driven `SkyPattern` / `GuidanceRelationship` / `LessonRoute` graph), `IMP-021`/`IMP-022` (Arabic `anwāʾ` sky culture, `UFUQ_PLAIN_V1` naming, CC BY-ND 4.0 unmodified figure lines, no positional statements on cards), `IMP-024` (van Wijk & Nuij flights), `IMP-025` (reticle pointing), `IMP-026` (learning path & mastery rings).
- **Strict historical, naming, and scientific layer separation:**
  - `OLD_ARABIAN`: `Banāt Naʿsh al-Kubrā` (four bier stars + three daughters, Ibn Qutayba §171), `al-Farqadān` (two leading bier stars of Lesser Banāt Naʿsh, §170 — kept strictly distinct from the 8-star compiled `Faʾs al-Raḥā`), `al-Kaff al-Khaḍīb` (Hennaed Hand), `al-Abyaḍ` (`α Cep`, facing `al-Jady` a spear's length away, §178), `al-Qarn` / `al-Qurḥa` (east of `al-Jady`, §174), `Kawkabā al-Firq`, `al-Jady` (§170), and `Suhayl` (§216).
  - `GRECO_ARABIC_SCHOLARLY`: `Dhāt al-Kursī` (al-Ṣūfī's 13-star seated figure; UFUQ's 5-star teaching outline stays explicitly disclosed).
  - `HOLD_FOR_CULTURAL_REVIEW` (`γ Cep` = `al-Rāʿī`): Ibn Qutayba §175 names `al-Rāʿī` among small stars between `al-Qurḥa` and `al-Jady` without identifying a specific modern star; `arabic-anwa.v1.json` excludes `HIP 116727` from `anwa-al-sha`'s 10 compiled members and contains a second `al-Rāʿī` (`al-Rāʿī al-Janūbī`, `HIP 86032` in `al-Rawḍa`). Do **not** label `HIP 116727` as `al-Rāʿī` in learner walkthroughs until a cultural/Arabic reviewer approves the identification (`ufuq-najdi-arabian-sky` gate).
  - `ANWA_FRAMING_IN_LEARNER_TEXT`: Use `anwāʾ` terms (`bier stars`, `daughters`, `bright star at the end of the zigzag`) in learner instructions rather than Greek/Western names (`Merak`, `Dubhe`, `Caph`); keep modern IAU names secondary/collapsible (`IMP-021`).
  - `MARITIME_ARABIAN` (Stage B only): Ibn Mājid / Sulaymān al-Mahrī altitude observations of the Southern Cross — kept separate from `OLD_ARABIAN` `anwāʾ`, from the 13-star `al-Shamārīkh` group, and from `arabic-anwa.v1.json`'s `al-Ṣalīb` (a 4-star group near `al-Nasr al-Ṭāʾir`, NOT Crux).
  - `MODERN_PEDAGOGICAL`: All inter-constellation tracing rays and horizon-clipped extensions. Never credited to the compilation and never modifying Stellarium *Arabic (Ancient)* CC BY-ND 4.0 line arrays.
  - No `NAJDI_TRADITION` claim is made for any tracing construction.

---

## Owner decisions required before Stage A implementation

1. **`D-REV-1` (Single Chair method — Option A only):** Confirm building **only** the 2-star **`β Cas → γ Cep` (+ ⅔ gap)** Chair guide (longest baseline `18.65°`, shortest extension `0.67×`, best p90 aiming-error spread `3.69°–4.3°`, halves implementation/test work) and **dropping the Outer-Legs Apex method** (most fragile to aiming errors: `6.86°–14.1°` p90, irrelevant ideal advantage under a `15°` tolerance).
2. **`D-REV-2` (Both Pekan scenario banks rebuilt with 1.5–2.0 h LST spacing):** Confirm applying the LST/tilt spacing rule to **both** `Banāt Naʿsh` and `Dhāt al-Kursī` banks (eliminating both the `15 Apr / 15 May` 2.0-minute duplicate AND the tight `0.7–1.3 h` Dhāt al-Kursī clustering), accepting ~4–5 genuinely distinct dark skies per helper at Pekan.
3. **`D-REV-3` (Three-state Phase 6 progress & per-helper unaided capstone):** Confirm keeping walkthrough completion, BKT skill mastery (`KC-01..KC-05`), and unaided capstone passes distinct in the UI — and decide whether Phase 6 completion requires **one unaided (`INDEPENDENT`) pass per helper family** (`Banāt Naʿsh` AND `Dhāt al-Kursī`, recommended) vs. a single unaided pass.
4. **`D-REV-4` (Stage A first, Stage B later — including Southern Cross as optional Pekan/global extension):** Confirm shipping Stage A (Pekan `anwāʾ` MVP) first, and keeping online random generation + full durable snapshots (Stage B1) and optional Southern Cross (`Crux`, visible to `23–30°` at Pekan as well as southern sites) / multi-location expansion (Stage B2) as separately gated follow-ups.
5. **`D-REV-5` (CRITICAL — `KC-03` definition at low-latitude Pekan):** Because `al-Jady` stands only `2.9–4.2°` above Pekan's northern horizon (where atmospheric extinction often hides a mag-2 star outdoors), decide whether **`KC-03`** should remain *"point to al-Jady (the star)"* or be reframed (with educational review) as *"locate the northern pole region just above the horizon (with al-Jady as confirmation when visible)"*. *(Walkthrough wording will already teach aiming at the pole point just above the north horizon, with `al-Jady` confirmed when clear.)*

---

## Progress

### Stage A — Pekan MVP (Immediate Priority)
- [x] **2026-11-29 — Gate A0:** Owner approved Stage A (constellation lines unchanged, Malaysia-only locations, better date/time variety & progress phasing)
- [x] **2026-11-29 — Milestone A1 — Honest Unbent Horizon-Clipped 3D Tracing** (`STRAIGHT_RATIO_EXTENSION` / `GUIDE_RAY` / `greatCircleRay`, fixed `3.98°` Dipper bend, added `β Cas → γ Cep` + ⅔ gap, one active guide at a time)
- [x] **2026-11-29 — Milestone A2 — Low-Pole `anwāʾ`-Framed Wording, Cultural Cards & UI Bug Fixes** (pole-point-first wording; `anwāʾ` framing; held `γ Cep = al-Rāʿī` for review; added §178 `al-Abyaḍ` & §174 `al-Qurḥa` optional cards; `al-Farqadān` context in `Banāt Naʿsh` skies only; fixed `LessonView.tsx` completion summary & True North hint)
- [x] **2026-11-29 — Milestone A3 — Phase 1 Onboarding, "Which Helper Is Up Tonight?", & Three-State Progress UI** (Phase 1 `ORIENTATION` + MySQL migration 2 `phase_completion` + `POST /api/v2/phases/:phaseId/complete`; Pause/Resume, Replay trace, Compare another time; three-state `learning-path.ts` & `LearningPathSidebar.tsx` fixing premature Phase 6 completion)
- [x] **2026-11-29 — Milestone A4 — LST-Spaced Pekan Scenario Banks (Both Helper Families)** (5 `Banāt Naʿsh` + 5 `Dhāt al-Kursī` skies spaced `1.58–2.22 h` LST, prevalidated comparison pairs, `helperRouteId` + `skyBucket` logged per attempt)
- [x] **2026-11-29 — Milestone A5 — Full Verification, Reference Tests, E2E Journeys & Docs Sync** (`check`, `test` 333/333, `test:reference` 157/157, `test:integration` 9/9, `test:e2e` 10/10, `build`, `exports:check`, `data:generate -- --check`)

### Stage B — Post-MVP Extensions (Separately Gated)
- [ ] **Stage B1 — Validated Online Random Night Generator & Full Durable Assessment Snapshots**
- [ ] **Stage B2 — Optional Non-`anwāʾ` Pekan Checks (Southern Cross / Mintaka) & Multi-Location Expansion**

---

## Surprises and discoveries (verified across two independent audits on `main@fd47942`)

1. **Low-pole Pekan reality (`2.94–4.17°` altitude):**
   - At Pekan, `al-Jady` never climbs above `4.17°`. Outdoors, atmospheric extinction near `3.5°` dims stars by ~3–5 magnitudes, making a 2nd-magnitude star frequently invisible from a lit campus. Furthermore, pointer endpoints (`5×` or `+⅔`) can fall at or below the geometric horizon.
   - *Design impact:* Aim at **"the sky just above the north horizon"** (`al-Jady` confirmed when clear), clip unbent guide rays cleanly at the horizon, and raise `D-REV-5` on `KC-03` scoring semantics.
2. **Aiming-error amplification makes `β Cas → γ Cep` (+ ⅔ gap) strictly superior to Outer-Legs Apex under a `15°` tolerance:**
   - With `0.25°` per-axis aiming error: `β Cas → γ Cep` p90 = **`3.69°`**, Dipper p90 = **`5.57°`**, Apex p90 = **`6.86°`**.
   - With `0.50°` per-axis aiming error: `β Cas → γ Cep` p90 = **`4.3°`**, Dipper p90 = **`9.1°`**, Apex p90 = **`14.1°`**.
   - Long baseline (`18.65°`) + short extension (`0.67×`) is dramatically more robust than short baseline (`5.73°`) + long extension (`5×`), and requires only 2 real stars instead of 5 stars + an imagined intersection! Note also that `18.65°` is **not** "nearby" — wording must describe looking *across* to `γ Cep`.
3. **`γ Cep = al-Rāʿī` cultural evidence gap & ambiguity (verified in `arabic-anwa.v1.json`):**
   - `HIP 116727` (`al-Rāʿī al-Shamālī`) is NOT in `anwa-al-sha`'s 10 compiled members, Ibn Qutayba §175 identifies no specific star, and `arabic-anwa.v1.json` also has `HIP 86032` (`al-Rāʿī al-Janūbī` in `al-Rawḍa`). Must hold `γ Cep = al-Rāʿī` for cultural review (`ufuq-najdi-arabian-sky`) before labelling it `al-Rāʿī` in lessons.
4. **Western star names clash with `anwāʾ` framing:**
   - `Merak`, `Dubhe`, and `Caph` come from the Ptolemaic/Greco-Arabic Bear & Chair nomenclature, whereas UFUQ teaches the `anwāʾ` sky (`UFUQ_PLAIN_V1`). Learner text should use `anwāʾ` descriptions (`the four bier stars of Banāt Naʿsh`, `the two at the end away from the daughters`, `the bright star at the end of the zigzag`).
5. **Lesser Banāt Naʿsh handle stars are effectively invisible at Pekan:**
   - `ζ, η, ε, δ UMi` are magnitude **`4.21–4.95`** at `5–12°` altitude, and Kochab (`β UMi`) is **below the horizon in all 6 current Dhāt al-Kursī scenarios**. Drop the "curved handle" field cue; present `al-Farqadān` only in `Banāt Naʿsh` skies as a culturally attested cross-check (§170).
6. **Both scenario banks are clustered — not just Apr/May:**
   - `Banāt Naʿsh`: `15 Apr 22:00` (`10.478 h`) vs `15 May 20:00` (`10.444 h`) = **`2.0 minutes` apart** (`0.34°` max star shift).
   - `Dhāt al-Kursī`: `21.2, 22.5, 23.6, 0.5, 2.2, 3.0 h` — tight gaps of **`0.7–1.3 h`**.
   - At Pekan, each helper is up for ~11–13 sidereal hours (less when dark and clear of the horizon), so `1.5–2.0 h` spacing yields **~4–5 genuinely distinct skies per helper**.
7. **Helper selection is a missing real field skill & `al-Abyaḍ` / `al-Qarn` were overlooked:**
   - In all 11 Pekan scenarios, **exactly one** of the two helpers is above the horizon — teaching *"Which helper is up tonight?"* directly prepares learners for real skies.
   - `al-Abyaḍ` (§178, `HIP 105199`) and `al-Qarn`/`al-Qurḥa` (§174, `HIP 108917`) are already curated and belong as optional described (not traced) cultural cards in Phase 3.
8. **Current `Banāt Naʿsh` guide bends `3.98°` at Dubhe (`lesson-service.ts:1528`, `overlay-layers.ts:130`), `LessonView.tsx:340` falsely claims Qibla on shorter phases, and `learning-path.ts:43` marks Phase 6 complete before any capstone.**
   - Meanwhile, `al-Jady`'s `0.627°` azimuth offset is ~4% of the `15°` tolerance — so `LessonView.tsx:409` is a minor wording polish rather than a scoring bug.
9. **Southern Cross reaches `23–30°` altitude at Pekan (`3.55° N`):**
   - It belongs as an optional Pekan (as well as global/southern) extension in Stage B, outside the core `anwāʾ` route — taking care never to confuse it with `arabic-anwa.v1.json`'s `al-Ṣalīb` (near `al-Nasr al-Ṭāʾir`).

---

## Decision log

| Date | Classification | Decision | Reason | Approver | Affected docs |
| --- | --- | --- | --- | --- | --- |
| 2026-11-29 | `PROPOSED` | Keep **6 phases and 5 report KCs (`KC-01..KC-05`)** for Pekan MVP; defer online generation & global sites to Stage B | Directly solves Pekan beginner tracing, progression, and sky-variety gaps while preserving FYP/BKT alignment | Owner | `LEARNING_PATH.md`, `PHASES.md` |
| 2026-11-29 | `PROPOSED` | Build **Option A only** (`β Cas → γ Cep`, `+ ⅔ gap`) for Phase 3; **drop Outer-Legs Apex** | Best error spread at every jitter level (`3.69°–4.3°` vs `6.86°–14.1°`), 2 real stars, halves overlay/test complexity | Owner | `relationships.v1.json`, `routes.v1.json` |
| 2026-11-29 | `PROPOSED` | Draw **unbent, horizon-clipped** straight extensions for both helpers; frame endpoints as **the sky just above the north horizon** (`al-Jady` as confirmation when clear) | Fixes `3.98°` Dubhe bend, avoids dangling below-horizon stubs, and matches outdoor Pekan low-pole visibility | Owner | `overlay-layers.ts`, `lesson-service.ts`, `routes.v1.json` |
| 2026-11-29 | `PROPOSED` | Use **`anwāʾ` learner wording** (bier stars, daughters, zigzag end); hold `γ Cep = al-Rāʿī` for cultural review; drop Lesser Banāt Naʿsh "curved handle" cue | Matches `UFUQ_PLAIN_V1` `anwāʾ` focus, respects `ufuq-najdi-arabian-sky` stop conditions, avoids invisible mag-4.3 handle stars | Owner | `routes.v1.json`, `arabic-anwa.v1.json` |
| 2026-11-29 | `PROPOSED` | Add **§178 (`al-Abyaḍ`) & §174 (`al-Qarn`/`al-Qurḥa`)** as optional cultural cards (described, not traced) and **`al-Farqadān`** as Banāt-Naʿsh-only cultural cross-check | Uses already-curated Ibn Qutayba passages honestly without conflating cultural context with geometric pointers | Owner | `routes.v1.json`, `LEARNING_PATH.md` |
| 2026-11-29 | `PROPOSED` | Rebuild **both** Pekan scenario banks by 1.5–2.0 h LST spacing (~4–5 skies/helper); record helper & sky bucket per attempt; add *"Which helper is up tonight?"* | Fixes both Apr/May (2.0 min) and Dhāt al-Kursī (`0.7–1.3 h`) clustering and tests BKT's single-skill assumption | Owner | `scenarios.v1.json`, `learning-path.v1.json`, `lesson-service.ts` |
| 2026-11-29 | `UNRESOLVED` | **`D-REV-5`:** Whether `KC-03` means *"find the pole point"* or *"find al-Jady the star"* | Low pole (`2.9–4.2°`) dims `al-Jady` outdoors; changes scoring & educational contract | Owner + Educational reviewer | `TUTORING_BKT_SPEC.md`, `routes.v1.json`, `lesson-service.ts` |

---

## Context and orientation

- **Content curation:** `data/curation/learning-path/learning-path.v1.json`, `data/curation/routes/routes.v1.json`, `data/curation/relationships/relationships.v1.json`, `data/curation/patterns/patterns.v1.json`, `data/curation/scenarios/scenarios.v1.json`, `data/curation/stars/route-star-crosswalk.v1.json`, `data/curation/sky-culture/arabic-anwa.v1.json`.
- **3D tracing & lesson UI:** `apps/web/src/lesson/WalkthroughView.tsx`, `apps/web/src/lesson/overlay-layers.ts`, `apps/web/src/lesson/LessonView.tsx`, `apps/web/src/lesson/learning-path.ts`, `apps/web/src/lesson/LearningPathSidebar.tsx`.
- **Server lesson & astronomy core:** `apps/api/src/lesson/lesson-service.ts`, `apps/api/src/lesson/figure-horizon.ts`, `packages/astronomy-core/src/profile/evaluate.ts`.

---

## Dependencies and manual inputs

- **Stage A star crosswalk:** Adding `HIP 116727` (`γ Cep`) and `al-Farqadān` (`HIP 72607`, `75097`) draws from already-acquired ESA Hipparcos 1997 raw evidence (`route-star-crosswalk.v1.json` + gate-C checks + `npm run data:generate` + PyERFA `test:reference`).
- **Cultural review item:** `γ Cep = al-Rāʿī` requires a dedicated `ufuq-najdi-arabian-sky` evidence review (Kunitzsch/dictionary vs. compilation `anwa-al-sha` membership + disambiguation from `al-Rāʿī al-Janūbī` `HIP 86032`) before any learner prompt uses the name `al-Rāʿī`.
- **Schema / persistence updates (Stage A):** Additive support for `phaseKind` (`ORIENTATION` / `SKILL` / `CAPSTONE`), per-attempt `helperId` + `skyBucket` metadata (descriptive, not extra BKT skills), and distinct walkthrough / unaided-capstone completion records.
- **Stage B dependencies (deferred):** PyERFA-validated solar altitude (`epv00`), full durable `ScenarioSnapshot` + active session persistence, sourced `ObserverPreset` manifests, and `MARITIME_ARABIAN` attribution for Crux.

---

## Scope guard

- **Protected outcomes:** Pure domain boundaries (`IMP-003`), server authority (`IMP-004`), atomic MySQL transactions (`IMP-015`), 5 report KCs (`KC-01..KC-05`), unmodified CC BY-ND 4.0 figure lines (`IMP-022`), no positional statements on explorer cards (`IMP-022`), `al-Jady` ≠ True North (`ADR-003`).
- **Explicitly deferred to Stage B:** Online random night generation, full restart-durable assessment snapshots, optional Pekan/global non-`anwāʾ` checks (Southern Cross `Crux`, Mintaka rising due east), and multi-location sourced observers.
- **Explicitly dropped:** Outer-Legs Apex method, "halfway between W and Dipper" rule, `al-Fargh al-Muqaddam` north extension, `al-Naẓm → al-Haqʿa` overhead North rule, and Lesser Banāt Naʿsh "curved handle" field cue.

---

## Milestones and implementation narrative

### Stage A — Six-Phase Pekan Learning Path (MVP)

| Phase | Title | Progress & BKT Rule | Walkthrough (Bright Anchor First, Low-Pole Honest, `anwāʾ` Framing) | Assessment & Transfer |
| --- | --- | --- | --- | --- |
| **1** | **The turning sky** | **Orientation (completion-only)** — no premature `KC-03` score | Rising East, Setting West, 3D Globe, Pole Turning (`"Everything slowly circles one point low in the north. Al-Jady stays almost at that point."`) with **Pause / Replay / Compare two prevalidated times** + unscored **predict-and-reveal** on the turning centre and **"Which helper is up tonight?"** check. | Marks orientation complete without polluting `KC-03`. |
| **2** | **Banāt Naʿsh** | `KC-01` + `KC-03` *(plus descriptive `"practised in X of N sky positions"`)* | 1) Anchor on the 4 bier stars + 3 daughters of `Banāt Naʿsh al-Kubrā`. 2) Draw **one unbent, horizon-clipped straight ray** through the two outer bier stars (away from the daughters) for ~5 gaps (~3 fists) down to the sky just above the north horizon. 3) Reveal the pole point & `al-Jady` (when clear). 4) Conditional cultural cross-check: `al-Farqadān` (Banāt Naʿsh skies only; no "curved handle"). 5) Optional cards: `al-Qafza`, `al-Ḥawḍ`. | Server picks a genuinely rotated Pekan preset from the LST-spaced `Banāt Naʿsh` bank (~4–5 distinct tilts). Records `helperId` + `skyBucket` per attempt. |
| **3** | **Dhāt al-Kursī** | `KC-02` + `KC-03` *(plus descriptive sky-position count)* | 1) Anchor on the 5-star zigzag (`Dhāt al-Kursī` / `al-Kaff al-Khaḍīb`). 2) Draw **one unbent, horizon-clipped straight ray** from the bright end star (`β Cas`) across `18.65°` through the lone star `γ Cep` (label pending cultural review — do not use `al-Rāʿī` until approved), continuing ~⅔ as far again down to just above the north horizon. 3) Reveal pole point & `al-Jady`. 4) Optional described (not traced) cultural cards: `al-Abyaḍ` (§178), `al-Qarn`/`al-Qurḥa` (§174), `Kawkabā al-Firq`, `al-Thurayyā`, `al-Sāʿid`. | Server picks a genuinely rotated Pekan preset from the LST-spaced `Dhāt al-Kursī` bank (~4–5 distinct tilts). Records `helperId` + `skyBucket` per attempt. |
| **4** | **True North** | `KC-04` | Estimate True North on the horizon below the pole point / `al-Jady` (reveal exact North mark separately) → East right, West left, South behind (`Suhayl` as attested southern landmark, distinct from exact south). | Estimate True North (`KC-04`), with polished non-literal prompt. |
| **5** | **The Qibla** | `KC-05` | Turn clockwise from known True North to Pekan's spherical Qibla bearing (`292° 07′`); same bearing every night at Pekan. *(Optional reflective lesson note only — never on cards — contrasting Pekan's ~68° right-of-north turn with Ibn Qutayba's historical Iraq rule §218.)* | Starting from True North, turn to face the Qibla (`KC-05`). |
| **6** | **The whole way (Capstone)** | **Three distinct UI states:** Walkthrough done · BKT `KC-01..05` mastery · **Unaided capstone pass(es)** *(recommended: 1 unaided pass per helper family)* | Optional quick check or skip straight to assessment. Includes **"Which helper is up tonight?"** recognition across unfamiliar skies where exactly one helper is above the horizon. | Unfamiliar Pekan night across both helper families & random heading → helper → pole/`al-Jady` → True North → Qibla. |

### Detailed Stage A Milestones

1. **Milestone A1 — Unbent, Horizon-Clipped 3D Straight-Extension Primitive (`contracts`, `catalogue-schema`, `apps/api/src/lesson`, `apps/web/src/lesson`)**
   - Replace bent `[Merak, Dubhe, Polaris]` rendering with `STRAIGHT_RATIO_EXTENSION`: computes ONE unbent great circle from `fromStarId` through `throughStarId` extended by `extensionRatio` (`5.0` for `Banāt Naʿsh`, `0.667` for `β Cas → γ Cep`) with optional subtle angular-gap marks along the sphere, **clipped cleanly at altitude `0°`** so no ray bends toward Polaris or dangles below the horizon.
   - Reveal `al-Jady` / the pole point in a separate frame/marker, showing **one guide line at a time** to prevent visual clutter.
   - Unit tests verifying `0.00°` kink at the pivot star, exact `5.0` and `0.667` spherical arc lengths, and exact horizon clipping when the endpoint dips below `0°`.

2. **Milestone A2 — `anwāʾ` Low-Pole Wording, Cultural Cards, Crosswalk & UI Fixes (`data/curation/`, `apps/web/src/lesson/LessonView.tsx`)**
   - Update all walkthrough & retry text to plain `anwāʾ` language and low-pole honesty:
     - *Banāt Naʿsh:* `"Find the four bier stars of Banāt Naʿsh. Take the two at the end away from the daughters. Follow that line from the lower-curve star through the top star, about five gaps (about three fists), down to the sky just above the north horizon. That point is north. Al-Jady sits there if the sky is clear enough to see it."`
     - *Dhāt al-Kursī:* `"Find the bright star at the end of the zigzag. Look across to the lone star [γ Cep — Arabic label pending review]. Continue about two-thirds as far again, down to just above the north horizon. That point is north. Al-Jady sits there if the sky is clear enough to see it."`
     - *al-Farqadān (Banāt Naʿsh skies only):* `"al-Farqadān, the two leading bier stars of Lesser Banāt Naʿsh, stand above al-Jady's corner of the sky."`
     - *True North:* `"Find al-Jady and lower your gaze to the horizon to estimate north. The sky turns around a point close to the star."`
   - Add §178 (`al-Abyaḍ`) and §174 (`al-Qarn`/`al-Qurḥa`) as optional described-only cultural cards in Phase 3; move faint companions (`al-Qafza`, `al-Ḥawḍ`, `Kawkabā al-Firq`, `al-Thurayyā`, `al-Sāʿid`) after the anchor.
   - Add `HIP 116727` (`γ Cep`) and `al-Farqadān` (`HIP 72607`, `75097`) to `route-star-crosswalk.v1.json` (from existing Hipparcos 1997 raw evidence) and extend PyERFA `test:reference`.
   - Fix `LessonView.tsx:340` (phase-accurate completion text, never claiming Qibla on Phases 2–4) and polish `LessonView.tsx:409` (estimation wording).
   - If `D-REV-5` approves pole-region scoring for `KC-03`, update `scorePointedLocation` target resolution + tests accordingly; otherwise keep `al-Jady` star scoring with pole-point walkthrough framing.

3. **Milestone A3 — Phase 1 Orientation, Helper-Choice Activity, Motion Controls & Three-State Progress (`catalogue-schema`, `contracts`, `apps/api`, `apps/web/src/lesson`)**
   - Add `phaseKind: 'ORIENTATION' | 'SKILL' | 'CAPSTONE'` so Phase 1 is completion-only with unscored **predict-and-reveal** (sky turning centre + *"Which helper is up tonight?"*) and does not score `KC-03` on a blank sky.
   - Add **Pause / Play**, **Replay trace**, and **Compare two prevalidated times** (labelled simulated dates/times) to `WalkthroughView.tsx`.
   - Update `learning-path.ts` & `LearningPathSidebar.tsx` to display three distinct states: (1) Walkthrough/Orientation done, (2) BKT mastery per skill (`KC-01..KC-05`) with descriptive sky-position counts (`"practised in 3 of 5 sky positions"`), and (3) Unaided capstone pass(es) (per helper family if `D-REV-3` confirms), fixing the premature Phase 6 completion bug at `learning-path.ts:43`.

4. **Milestone A4 — LST-Spaced Pekan Scenario Banks (Both Helpers) & Attempt Metadata (`data/curation/scenarios/scenarios.v1.json`, `learning-path.v1.json`, `apps/api/src/lesson/`)**
   - Rebuild **both** `Banāt Naʿsh` and `Dhāt al-Kursī` Pekan scenario banks with `1.5–2.0 h` LST spacing (~4–5 genuinely rotated dark skies per helper inside `[2025-09-03, 2026-05-31)`), replacing both the `15 Apr / 15 May` 2.0-minute duplicate and the tight `0.7–1.3 h` Dhāt al-Kursī cluster.
   - Retain prevalidated dark-sky pairs for safe in-walkthrough time comparisons.
   - Record `helperId` and `skyBucket` alongside each committed attempt so thesis analysis can evaluate whether BKT's single-skill assumption holds across different sky tilts.

5. **Milestone A5 — Full Stage A Verification & Documentation Sync**
   - Run all mandatory gates (`npm run check`, `npm run test`, `npm run test:reference`, `npm run test:integration`, `npm run evidence:bkt-sensitivity -- --check`, `npm run build`, `npm run exports:check`, `npm run test:e2e`, `npm run data:generate -- --check`).
   - Synchronize `docs/LEARNING_PATH.md`, `docs/IMPLEMENTATION_DECISIONS.md`, `docs/PHASES.md`, `docs/STATUS.md`, and `docs/HANDOFF.md`.

### Stage B — Post-MVP Extensions (Separately Gated After Stage A)

- **Stage B1 — Validated Online Random Night Generator & Full Durable Assessment Snapshots:**
  - PyERFA-validated solar altitude (`epv00`), explicit twilight/altitude selection margins (never claiming outdoor visibility guarantees), bounded rejection draws, and full durable persistence of issued sky + `IssuedTaskCues` + scoring/tolerance versions + active session state across restarts.
- **Stage B2 — Optional Non-`anwāʾ` Pekan Checks & Multi-Location Expansion:**
  - Optional Pekan/global extensions outside the core `anwāʾ` track: **Southern Cross (`Crux 4.5×`, reaches `23–30°` altitude at Pekan in season)** with separate `MARITIME_ARABIAN` attribution (Ibn Mājid / Sulaymān al-Mahrī) and explicit separation from `al-Shamārīkh` (13 stars) and `al-Ṣalīb` (near `al-Nasr al-Ṭāʾir`); **Mintaka rising due east** (`~0.3°`).
  - Sourced multi-location `ObserverPreset` manifests (OSM + Copernicus DEM + EGM2008), observer-specific PyERFA & Qibla fixtures, polar-twilight / equatorial Polaris horizon-crossing (`±0.63°`) / undefined-bearing edge cases, and multi-site Qibla comparison after approvals.

---

## Commands (for future implementation verification)

Run from `c:\Users\abboutsi\Documents\FYP\UFUQ`:

- `npm run data:generate -- --check`
- `npm run check`
- `npm run test`
- `npm run test:reference`
- `UFUQ_TEST_MYSQL_URL=$(node scripts/dev/mysql-local.mjs url test) npm run test:integration`
- `npm run evidence:bkt-sensitivity -- --check`
- `npm run build && npm run exports:check`
- `npm run test:e2e`

---

## Validation and acceptance (Stage A)

- **3D tracing geometry (unit-tested on Hipparcos vectors):**
  - `Banāt Naʿsh`: `0.00°` bend at pivot star; `5.0` gaps = `26.85°` beyond top outer bier star (ends `2.61°` from `al-Jady`, passes `1.91°` closest approach); clips cleanly at `0°` altitude when endpoint falls below horizon.
  - `Dhāt al-Kursī`: `0.00°` bend at `γ Cep`; `0.667` extension past `18.65°` baseline (ends `3.09°` from `al-Jady`); clips cleanly at `0°` altitude.
- **Scenario diversity (unit-tested across both helper banks):**
  - Every pair of assessment presets within the same helper family is separated by `≥ 1.5 h` LST (eliminating both the `2.0 min` Apr/May pair and `0.7–1.3 h` Chair clustering).
  - Every time-comparison pair stays strictly inside `2025-09-03..2026-05-31`, dark, and helper-complete.
- **Progress, cultural & UI integrity (unit + Playwright E2E):**
  - Phase 1 completes without scoring `KC-03`; Phase 6 cannot display complete until unaided capstone pass condition (`D-REV-3`) is met; `LessonView.tsx:340` displays phase-accurate completion text.
  - No learner text uses unapproved `al-Rāʿī = γ Cep` identification, Western star names as primary labels, or invisible Lesser Banāt Naʿsh handle cues.
- **Zero regressions** across PyERFA, MySQL integration, BKT sensitivity, bundle authority (`exports:check`), and CC BY-ND unmodified compilation lines.

---

## Idempotence, rollback, and recovery

- Stage A persistence changes (orientation completion, unaided capstone pass record, `helperId`/`skyBucket` attempt metadata) are strictly additive migrations with safe defaults for existing accounts.
- Deprecated near-duplicate scenario IDs remain readable for historical session replay while excluded from `ASSESSMENT_POOL`.

---

## Risks and safeguards

- **Risk 1 — Outdoor invisibility of `al-Jady` at Pekan (`2.9–4.2°` altitude):** *Safeguard:* Pole-point-first wording, horizon-clipped rays, and explicit `D-REV-5` owner/educational decision on `KC-03`.
- **Risk 2 — Unapproved `γ Cep = al-Rāʿī` identification:** *Safeguard:* Hold the Arabic label behind a `ufuq-najdi-arabian-sky` review gate; use a neutral placeholder/designation until approved.
- **Risk 3 — Small rotated-sky bank (~4–5 skies/helper at Pekan):** *Safeguard:* Honest expectation setting, non-repeating server draw preference, and descriptive `"practised in X of N sky positions"` UI rather than pretending 11 clustered dates are 11 different skies.
- **Risk 4 — CC BY-ND 4.0 & positional-card boundary:** *Safeguard:* Compilation polylines remain untouched; optional Qibla reflection stays strictly in lesson text, never on explorer cards.

---

## Evidence for the thesis

- Independent geometric & aiming-error sensitivity proof justifying unbent `Banāt Naʿsh` (5-gap) and `β Cas → γ Cep` (+ ⅔-gap, `3.69°–4.3°` p90) over the bent legacy overlay and the fragile Apex method (`6.86°–14.1°` p90).
- LST-spacing proof across both Pekan scenario banks (~4–5 genuinely distinct dark skies per helper) and per-attempt `helperId`/`skyBucket` logging to test BKT's single-skill assumption.
- PyERFA `test:reference` fixtures for `HIP 116727` (`γ Cep`) and `al-Farqadān` (`HIP 72607`, `75097`).
- Playwright E2E and MySQL integration logs proving Phase 1 orientation isolation, three-state Phase 6 progress, horizon-clipped straight rays, and phase-accurate UI messaging.
