# Implementation decisions

This register contains only choices that affect code structure, runtime behavior, or
tests. **Approved** choices may be implemented. **Provisional** choices may be used
behind a replaceable boundary and must be pinned when introduced. **Unresolved**
choices block only the affected behavior; they do not block unrelated scaffolding.
Historical report/deviation/authority status remains in `governance/`.

## IMP-001 — Repository form

- **Decision:** Repository and application shape.
- **Current choice:** TypeScript modular monorepo with `apps/web`, `apps/api`, pure
  domain packages, shared contracts/schema packages, and a catalogue tool.
- **Status:** approved
- **What code it affects:** Root workspace, package folders, TypeScript references,
  import boundaries, build graph.
- **Validation required:** A clean checkout discovers every workspace; forbidden-import
  checks prove dependencies point inward and pure packages compile without app/runtime
  dependencies.

## IMP-002 — Runtime stack

- **Decision:** Primary application technologies.
- **Current choice:** React with React Three Fiber/Three.js in the browser,
  Node.js/Express in the API, and MySQL/InnoDB for durable persistence.
- **Status:** approved
- **What code it affects:** Web/API entry points, adapter packages, database adapter,
  dependency manifest.
- **Validation required:** Minimal build/type checks for both apps and an adapter smoke
  test; real MySQL validation begins when persistence is introduced.

## IMP-003 — Dependency direction

- **Decision:** Separation of domain, application, and adapter code.
- **Current choice:** `astronomy-core`, `assessment-core`, and `tutoring-core` are pure;
  BKT, observation semantics, and adaptive policy are logically separate modules inside
  `tutoring-core`; application use cases own ports; adapters depend inward.
- **Status:** approved
- **What code it affects:** Package public APIs, project references, lint/import rules,
  composition roots.
- **Validation required:** Automated forbidden-import and browser-bundle tests plus
  isolated compilation/unit tests for pure packages.

## IMP-004 — Server authority and contracts

- **Decision:** Location of authoritative assessment/adaptation behavior.
- **Current choice:** Versioned API contracts carry raw learner evidence; the API owns
  scenario validity, scoring, model decisions, revisions, and next scaffold state.
- **Status:** approved
- **What code it affects:** Contracts, web API client, API use cases, scenario and
  assessment interfaces.
- **Validation required:** Contract tests and a build check proving authoritative
  scorer/target/tolerance entry points are absent from the browser bundle.

## IMP-005 — Workspace and build tooling

- **Decision:** Concrete monorepo/build configuration.
- **Current choice:** npm workspaces, pinned supported Node.js and TypeScript versions,
  TypeScript project references, and Vite for the web application.
- **Status:** provisional
- **What code it affects:** Root/package manifests, lockfile, `tsconfig` hierarchy,
  web build configuration, scripts.
- **Validation required:** Pin exact versions in Phase 0; verify clean `npm ci`, build,
  type-check, and workspace script execution before adding behavior.

## IMP-006 — Automated test tooling

- **Decision:** Test runners used by the implementation workflow.
- **Current choice:** Separate fail-closed Vitest configurations for unit, reference,
  and integration tests, plus Playwright for browser tests. Inactive later-phase suites
  are omitted from Phase 0 CI rather than reported as passing; real MySQL tests activate
  the integration suite when persistence appears.
- **Status:** provisional
- **What code it affects:** Test configuration, package scripts, fixtures, CI jobs.
- **Validation required:** Phase 0 self-tests prove test discovery, deterministic seed
  reporting, failure exit codes, and separation of unit, reference, integration, and E2E
  suites.

## IMP-007 — Repository package layout

- **Decision:** Initial folders and package names.
- **Current choice:** Use exactly eight npm workspaces: `apps/web`, `apps/api`,
  `packages/astronomy-core`, `packages/assessment-core`, `packages/tutoring-core`,
  `packages/contracts`, `packages/catalogue-schema`, and `tools/catalogue`. Keep
  `tools/astronomy-reference` as a separate non-npm Python/Astropy fixture producer.
- **Status:** approved
- **What code it affects:** Folder creation, explicit workspace list, dependency graph,
  public entry points, code-independent reference environment with lineage disclosure.
- **Validation required:** No unresolved scientific, cultural, BKT, participant,
  security, or deployment value changes these folder/package boundaries.

## IMP-008 — Catalogue source and runtime subset

- **Decision:** Exact catalogue/table/version, licence/access route, subset, fields,
  quality rules, and canonical runtime artifact.
- **Current choice:** The corrected 2008-09-16 CDS/VizieR I/311 `hip2.dat` table,
  supplements, and 19-HIP allowlist define only the bounded local Phase 1 parser spike.
  That spike preserves every source field and solution/multiplicity/quality record,
  fails on missing/duplicate/invalid rows or supplements, maps its source-supported
  `pmRA` directly to the starred-alpha normalized field, and keeps all raw/derived rows
  local while rights remain unresolved. Milestone 2D.1 now prefers fixed ESA Gaia DR3
  version 1.1 `gaiadr3.gaia_source` as the single-source-first production candidate.
  It is not active or row-approved. Milestone 2D.1B retains exact fixed-release ADQL,
  service/table identities, ignored response bytes, acquisition metadata, per-file
  hashes, schema metadata, and a query manifest. Those bytes verify 8/19 technical HIP
  matches, five rows with both RV/error fields, and no `HIP 11767` match. Named
  reviewers must still establish physical components, positive-parallax/systematics,
  applicable five-/six-parameter covariance, separate RV uncertainty, the explicit
  `UNKNOWN_NOT_PROVIDED` astrometry-RV cross-covariance omission, finite suitable RV,
  source quality, and immutable provenance. Milestone 2D.1A approves the analytic
  `GAIA_DR3_TCB_TO_TDB_COMPATIBLE_V1` adapter: native and normalized states remain
  distinct; the same epoch event is converted with IAU B3; proper motions, parallax,
  uncertainties and covariance receive the pinned compatible-system mapping; and the
  spectroscopic-RV measure is preserved without scaling pending a component-specific
  propagation-proxy approval. Gaia derived-output deployment and public Git tracking
  remain `RIGHTS_INTERPRETATION_REQUIRED`; local analysis with attribution may
  continue while raw/query-derived material stays ignored and local. ESA Hipparcos
  1997 is only a
  possible bright-star astrometry fallback and
  supplies no general RV; Polaris additionally needs one approved primary systemic-RV
  authority. No blanket Gaia/Hipparcos/PCRV/XHIP merge is approved. Cultural records
  reference `starId`, never copied coordinates or a permanently coupled external
  identifier; crossmatch and per-field authorities remain distinct.
  **Milestone 2D.1D (2026-11-01, owner-delegated) supersedes the Gaia-first preference for
  the V1 route stars.** ESA Hipparcos 1997 `hipparcos1.hip_main` (epoch J1991.25(TT),
  CC BY-NC 3.0 IGO, "Credit: ESA") is the single astrometric source for the 13 route
  stars. Hash-bound ESA TAP evidence shows complete five-parameter astrometry,
  correlations, and positive parallax for all 19 candidates. Radial velocity uses the
  ScientificProfileV1 Amendment A1 bounded-omission state (worst 0.081 mas per km/s to
  2040), so no RV catalogue is merged. Noncommercial academic derived artifacts may be
  tracked and deployed with credit. Gaia DR3 and DR4 serve only as cross-checks, and
  I/311 stays the parser spike. Row component/quality records and scientific review
  remain open. See `spikes/PHASE1_ROUTE_CATALOGUE_DECISION.md`.
  **2E (2026-11-02):** `data/generated/route-stars-hipparcos1997-v1.json` is the
  generated runtime artifact (13 rows, native fields, covariance, A1 bounds, stable
  `starId` crosswalk in `data/curation/stars/`), `REVIEW_REQUIRED`.
- **Status:** `CATALOGUE_AUTHORITY_BLOCKED` (Gaia DR3 is the preferred candidate;
  adapter A and immutable query gate B are closed; I/311 remains a local
  non-redistributing spike; production row authority/minimal allowlist, Polaris authority, and
  derived-artifact rights remain open under Milestone 2D.1)
- **What code it affects:** Catalogue acquisition adapter, transform/schema fields,
  generated artifact, scientific fixtures.
- **Validation required:** For the source selected by 2D: transport/hash verification,
  source-specific parse/join rules, schema/range/quality reporting, sorted unique
  selection, byte-identical rebuild, provenance/licence manifest, crosswalk integrity,
  and scientific row review. The existing fixed-width/supplement/HIP checks apply only
  if 2D retains I/311. Falak/cultural review remains separate before learner-facing use.
  For Gaia DR3, retain both official Hipparcos-2 crossmatch tables and all required
  `gaia_source` scientific, covariance, RV, variability/non-single-star and quality
  evidence plus applicable linked NSS/variability/RV records; reject an ambiguous or
  component-mismatched row, preserve 64-bit source IDs as strings, and never replace
  missing RV or covariance with zero. Verify the compatible adapter's exact constants,
  epoch-event conversion, field/Jacobian maps, one-time application, fail-closed
  evidence, and native/normalized provenance before it can generate an active row.

## IMP-009 — Astronomy transformation pipeline

- **Decision:** Exact reference-frame/time/Earth-orientation/observer transformation
  algorithm, supported range, effects, failure modes, and error budget.
- **Current choice:** The Milestone 2C evidence audit confirms the typed state
  boundaries, I/311 ICRS input/frame label, starred-alpha `pmRA`, UTC/TAI/TT/UT1 roles,
  fixed sign/horizontal conventions, structured-outcome requirement, and the
  code-independent comparison protocol with explicit lineage. Milestone 2C.1 records
  ESA Gaia DR1's direct I/311-specific
  `J1991.25` usage as source support for the Julian representation. It does not find an
  I/311 time scale. Preserve the label/representation and make source-derived
  propagation unavailable until exact authority or named astronomy-review approval
  supplies the scale. Milestone 2C.2 first proposed a componentized SOFA
  `2023-10-11` CIO-family route; the focused 2C.6 route audit now makes its bounded
  production mapping normative. Production implements a UFUQ-owned pure-TypeScript
  subset derived from exact lower-level SOFA C semantics: strict `pmsafe`-derived full
  space motion to the J2000.0 TDB epoch interface, pinned `epv00` Earth/Sun state,
  `pnm06a`/CIO model orientation, declared-ellipsoid observer construction, an
  `apco`/`apcs`-derived context, `atciq`-derived ICRS-to-CIRS, and only the geometric
  part of the `atioq`-derived local transformation. It requires approved epoch and
  derivative scales, `mu_alpha_star`, Dec motion, positive parallax/equivalent
  distance, finite radial velocity, leap data, `UT1-UTC`, `xp`, `yp`, and an approved
  observer. It includes frame bias, IAU 2006 precession with IAU 2000A nutation,
  annual aberration, solar deflection, Earth rotation, polar motion and diurnal
  aberration. Observer velocity carries the diurnal term through the `apcs`/`atciq`-
  derived context and the later local `diurab` term is disabled as redundant, matching
  SOFA `apco`. Observed `dX`,`dY`, extra-body deflection and refraction are explicitly
  outside V1 and remain unbounded rather than zero. Missing or unapproved required
  row/operational inputs fail closed.
  Astropy `8.0.1` remains a reference path independent of production code/dependencies,
  not a scientifically lineage-independent oracle; the SOFA-derived production subset
  and Astropy/PyERFA/ERFA share scientific lineage, and composed ERFA `atco13` remains
  only a same-family consistency check. Current official package/repository/licence
  evidence finds no third-party TypeScript package that matches the V1 model, EOP,
  warning/status and offline boundary. ERFA or official SOFA C compiled to WebAssembly
  is a reviewed fallback if the owned subset proves unmaintainable, not the selected
  implementation or a stronger oracle. The ScientificProfileV1 time audit makes normative
  a whole-second Z-only restricted subset of RFC 3339 at the UTC astronomy input;
  conditional exact-date leap validation; typed UTC quasi-JD, TAI, TT, and UT1 states;
  a versioned `SupportedTimeDomain` with explicit endpoints and complete required-field
  coverage; no local/current-time or unlabeled-JD fallback; explicit geodetic observer
  provenance and uncertainty;
  immutable hash-addressed offline EOP/leap bundles; separately reviewed atomic
  updates with prior-bundle replay; separate source-quality, artifact integrity,
  field-coverage/interpolation support, publisher-validity, acquisition-lifecycle and
  scientific-approval states for every required EOP field; a
  supported-domain intersection rule; and explicit non-result/result outcome families.
  The final leap/EOP audit accepts only independently approved final Bulletin B/final-
  derived `UT1-UTC`,`xp`,`yp`, selects Gazette 13's four-point example with complete
  support, interpolates UT1 through continuous `UT1-TAI`, restores the IERS Conventions
  2010 ocean-tide and applicable libration terms exactly once after interpolation, and keeps Bulletin C as
  leap-event authority with a separately selected official IERS/IANA machine transport.
  It forbids request-time download/cache fallback, zero/nearest/extrapolated EOP,
  estimate/preliminary/prediction fallback, expired-for-request leap data, and every
  unapproved field quality or degraded execution. No production artifact/hash, exact
  restoration source/configuration, update cadence, observer datum/range, concrete date
  endpoint, prediction horizon, degraded bound, or wire serialization is approved.
  Concrete date values are activation data derived in 2D/2E from the approved domain
  intersection; their absence does not block generic implementation. The semantic-
  scope and leap/EOP audits make core deterministic failure precedence and field-
  specific fail-closed dispositions normative, while stable wire codes remain under
  review. ScientificProfileV1 normatively emits
  geometric-only output, requests no refraction or atmosphere, supplies no default
  atmosphere, keeps geometric, refracted-apparent, physical-dip, terrain, renderer,
  and learner horizon meanings distinct, emits no aggregate visibility, and retains
  earlier valid scientific states through later classifications, including all
  geometric coordinates, provenance, warnings, and statuses. SOFA/Astropy input/
  default/low-altitude behavior is evidence, not UFUQ policy. The model, input ranges/provenance,
  near/below-horizon domain, warnings, physical dip, terrain, photometric/daylight,
  extinction/transparency, cloud/weather, light-pollution, renderer, and learner-
  eligibility policies remain unresolved. No approved or warning-bearing refracted
  result is reachable before the model/input/domain/warning/tolerance/operating-domain
  gates and named astronomy review are complete. Milestone 2C.5A freezes a separate
  24-record scientific experiment protocol and machine registry. It classifies 17
  synthetic-only records as runnable for bounded measurement/invariant evidence, five
  as project-decision blocked, one as required-data blocked, and one as deferred until
  production exists. It adds no numerical body/result, source-derived input,
  production selection, or tolerance. Same-family Astropy/PyERFA/ERFA agreement is
  explicitly non-independent, and all numerical measurements remain without
  acceptance until AST-006 approves bounded terms and an operation-specific
  threshold; the 2C.5C review-draft ledger supplies neither. Milestone 2C.5B then
  completes 9/9 reviewed Batch 01 synthetic scopes inside the non-production
  Python tool. It promotes the unchanged locked PyERFA release to a direct tool
  dependency, passes 24 exact guard/status/replay checks with no failures, and has six
  measurement-only checks covering 27 measurement records, all
  `MEASURED_NO_ACCEPTANCE`. It adds no production implementation, source-derived
  propagation, independent scientific validation, or policy/tolerance approval.
  Milestone 2C.5C interprets those frozen results in a separate 49-term AST-006
  ledger: 45 terms retain an unbounded numerical-bound state and four aggregate
  ledger terms are exact non-numerical guards, distinct from the 24 Batch checks. It
  separates source, model, Earth-orientation/time, observer, atmosphere,
  implementation, scene, and learner layers; keeps scene and learner budgets outside
  astronomy accuracy; defines boundary-specific metrics and candidate conservative/
  covariance/RSS rules; and ranks the remaining runnable synthetic experiments.
  Every required numerical term remains unbounded, RSS remains prohibited without
  justified independence, all six tolerance classes are blocked, and the review
  recommendation is `FINAL_TOLERANCE_NOT_JUSTIFIED`. No hashed Batch input changed.
  Milestone 2C.6 defines `ScientificProfileV1` and separates lifecycle
  gates. V1 is one-preset, one-bounded-UTC-domain, source-neutral, offline,
  fail-closed, geometric-only, refraction-disabled, and without aggregate visibility.
  Its generic `ObserverPreset` contract and the UMPSA Pekan Faculty site identity are
  preimplementation semantics; exact coordinates, Earth model, typed height, accuracy,
  provenance and immutable observer artifact move to 2D. I/311 source authority also
  moves to 2D if retained. Production/reference residuals,
  any stronger independent validation required by the claimed release boundary,
  numerical error-budget population, and tolerance approval follow implementation and
  do not precede it. The semantic-scope audit makes the profile boundary, geometric-
  only/refraction-disabled/no-visibility scope, and outcome/precedence/singularity/
  warning/pending-validation contracts normative. `GEOMETRIC_RESULT_PENDING_VALIDATION`
  is executable after the remaining gates; `APPROVED_GEOMETRIC_RESULT` remains
  unreachable until postimplementation scientific acceptance. The route/effect/
  production mapping and final-only leap/EOP semantic policy are resolved for
  implementation entry. Exact production EOP/leap artifacts, field evidence,
  interpolation/restoration configuration, concrete observer record and actual
  supported-time bounds are 2D/2E activation data, not additional 2C blockers.
- **Status:** approved for bounded ScientificProfileV1 implementation entry; real-data
  execution and scientific acceptance remain gated
- **What code it affects:** Astronomy-core transformations, scenario inputs,
  reference fixtures, errors, and scientific tolerances.
- **Validation required:**
  - **PRE_IMPLEMENTATION:** implement the now normative pure-TypeScript route/effect/
    final-only leap/EOP mapping and typed
    UTC/time-domain boundary, exclusions, fail-closed precedence, warnings/statuses,
    and pending-validation outcome without promoting it to scientific acceptance.
    Review Batch 01 only for its bounded synthetic claims.
  - **2D/2E ACTIVATION:** select and approve exact official EOP/leap bytes, Bulletin C
    consistency, per-field final support, exact IERS interpolation/restoration source
    configuration, bundle hashes, observer/source artifacts and supported-time bounds
    before any real ProfileV1 execution. **2D.2 (2026-11-01)** has selected the sources:
    the IERS NTP leap transport `leap-seconds.3992312697`, the coherent
    ITRF2014-consistent Bulletin B 453–461 final series, and the IERS Conventions (2010)
    v1.0.0 restoration routines, with hash-bound evidence
    (`spikes/PHASE1_TIME_EOP_OBSERVER_AUTHORITY.md`). Named review of the bundle and
    the 2E activation of the supported-time bounds remain.
  - **IMPLEMENTED (2026-11-02):** `packages/astronomy-core` implements the route; 2E
    derived the domain `2025-09-03T00:00:00Z` (inclusive) to `2026-05-31T00:00:00Z`
    (exclusive). Implementation decisions: `CATALOGUE_TT_EPOCH_TO_TDB_GEOCENTRIC_V1`,
    `TT_RATE_EQUALS_TDB_RATE_IAU2006_B3`, restoration evaluated at the TT MJD, the
    opt-in `REVIEW_PREVIEW` scope, and the `SYNTHETIC_TECHNICAL_FIXTURE` scope. See
    `spikes/PHASE1_2E_IMPLEMENTATION_AND_REFERENCE.md`.
  - **POST_IMPLEMENTATION:** compare the TypeScript implementation with pinned
    reference fixtures across the approved domain, record residuals and statuses,
    populate `F-001`/`F-005` and other applicable ledger evidence, activate
    `test:reference`, and seek operation-specific tolerance approval before scientific
    acceptance. **2026-11-02:** `test:reference` is active; 104 cases match PyERFA to
    8.9e-16 rad against the SOFA 1e-12 rad implementation-fidelity bound. F-001/F-005
    population and tolerance approval remain.
  - **STRONGER_INDEPENDENT_VALIDATION:** evaluate USNO NOVAS or another genuinely
    independent positional-astronomy path. Astropy/PyERFA/ERFA/SOFA shared lineage
    cannot satisfy this stage.

## IMP-010 — Scene coordinate adapter

- **Decision:** Mapping from horizontal astronomy coordinates to Three.js.
- **Current choice:** Domain ENU maps to Three.js `+X east`, `+Y up`, `-Z north`; scene
  code is an adapter and never the astronomy oracle. It consumes a labelled valid
  direction with its pending-or-approved validation state, never promotes that state,
  and does not apply refraction, horizon corrections, or scientific visibility policy.
- **Status:** approved
- **What code it affects:** Astronomy-to-scene adapter, camera orientation, raycasting,
  deterministic scene tests.
- **Validation required:** Cardinal-direction, horizon/zenith, camera, and raycast tests
  independent of screenshots. **2026-11-02:** implemented in
  `apps/web/src/scene/mapping.ts` with those tests in `mapping.test.ts`.
  **2026-11-02 (sky explorer):** the planetarium renderer projects ENU directions through
  a view frame equivalent to this mapping (camera at the origin) with five zenithal
  projections (Calabretta & Greisen 2002), and picks stars in screen space with the same
  projector, because a Raycaster cannot follow non-linear projections. Projection,
  orientation and scaling tests are in `apps/web/src/sky/sky-math.test.ts`
  (`docs/SKY_EXPLORER.md`).

## IMP-020 — Display-only background star field

- **Decision:** How stars other than the route stars are positioned for the sky explorer
  and as lesson backgrounds.
- **Current choice:** `SkyDisplayPolicyV1`: the ScientificProfileV1 stage-9 route inside
  the same gated evaluation, accepting SOFA's minimum-parallax override (status 1) for
  non-positive Hipparcos parallaxes and the coarse h/m/s position for stars without an
  astrometric solution, each flagged. Results are display only and never targets. The
  field is every Hipparcos star with V <= 6.5 plus the figure stars
  (`sky-field-hipparcos1997-v1`, `REVIEW_REQUIRED`).
- **Status:** provisional (owner/reviewer approval of the field artifact pending)
- **What code it affects:** `astronomy-core/src/profile/sky-display.ts`,
  `apps/api/src/sky`, lesson star fields, `tools/catalogue/src/generate/sky.ts`.
- **Validation required:** Equality with the ProfileV1 route for ordinary stars, the
  flagged cases, approval gating and byte-reproducible generation
  (`packages/astronomy-core/tests/sky-display.test.ts`, `docs/SKY_EXPLORER.md`).

## IMP-021 — Arabic (anwāʾ) sky culture in the explorer

- **Decision:** Which sky culture the explorer teaches, and how its names, figures and
  notes are sourced and drawn.
- **Current choice:** owner instruction of 2026-11-05.
  - The explorer shows only the Arabic sky of the anwāʾ (`sky-culture-arabic-anwa-v1`,
    from `data/curation/sky-culture/arabic-anwa.v1.json`): 114 figures and 123 star
    names, in Arabic script with an IJMES transliteration.
  - Names and memberships follow the owner's navigation compilation (Stellarium *Arabic
    (Ancient)*, cited per record, line arrays never used), checked against Ibn Qutayba,
    al-Marzūqī and Ibn ʿĀṣim.
  - Notes are cited UFUQ paraphrases; identification disagreements are recorded and
    shown, never resolved silently.
  - Lines follow `UFUQ_TREE_V1` (`MODERN_PEDAGOGICAL`).
  - The IAU figures and the culture selector are removed. IAU WGSN names remain only as
    origin information on the star card.
  - The contract is `sky.v2`.
- **Status:** implemented on `REVIEW_PREVIEW` and the synthetic fixture; cultural,
  Arabic-language, identification and educational review pending
  (`docs/ARABIC_SKY_CULTURE.md`).
- **What code it affects:**
  - `tools/catalogue/src/generate/arabic-sky.ts`;
  - `apps/api/src/sky` and `apps/api/src/data/artifacts.ts`;
  - `packages/contracts/src/sky.ts`;
  - `apps/web/src/explorer` and `apps/web/src/sky/SkyCanvas.tsx`.
- **Validation required:**
  - generator tests (tree rule, ring closure, parent detection, label policy, structural
    validation);
  - API and web unit tests, and the e2e star and figure cards;
  - a named reviewer's approval of the artifact before the strict scope shows it.
- **Linked phase:** sky explorer (after Phase 3). The navigation relationships
  (`docs/references/syntheses/anwa-navigation-relationships.md`) are Phase 2 route and
  tutorial candidates.
- **Superseded in part by IMP-022 (2026-11-05):** lines, card content and the
  transliteration shown to learners.

## IMP-022 — Compilation lines, learner cards and the explorer's look

- **Decision:** How the explorer draws the anwāʾ figures, what the information cards
  say, and how names are written and styled.
- **Current choice:** owner instruction of 2026-11-05 ("there is no line between HIP
  27989 and HIP 26727 and there are wrong lines"; review the Stellarium *Arabic
  (Ancient)* compilation).
  - **Lines.** Each figure's lines are the compilation's `lines` arrays, reproduced
    unmodified (`COMPILATION_LINES_UNMODIFIED`, layer `MODERN_COMPILATION`):
    - each polyline is read as its consecutive pairs;
    - one-star markers draw nothing;
    - UFUQ adds no segment.
    The arrays are copied verbatim into the curation; a check against the pinned copy
    found all 116 identical. Three al-Qidr segments are not drawn because two of its
    stars (HIP 102727, 102775) are outside the display field; they are recorded as
    `omittedSegmentsNotInField`. `UFUQ_TREE_V1` is retired.
  - **Licence basis.** CC BY-ND 4.0 §2(a)(1)(A) lets anyone reproduce and share the
    material "in whole or in part". §2(a)(4) allows changes of format and medium,
    which never produce Adapted Material. Redrawing the unchanged line list on UFUQ's
    star field, with attribution, is therefore permitted. Adding, moving or editing
    segments would be adaptation and stays forbidden. Attribution names the author, the
    work, the licence with its link, and says the lines are unchanged. This replaces the
    2026-11-01 reading that any import of the line arrays is a derivative. The owner may
    still ask the author for permission to adapt, for example to complete al-Qidr.
  - **Cards.** Each figure and star has `about`: an interesting fact in UFUQ's own words
    that combines the cited sources, in plain ASCII.
    - Positional descriptions (where to look, which star is beside which) are left out,
      because the learner sees the sky.
    - Statements that hold only in one place are left out: Iraq qibla rules, "low on the
      horizon", "rises together with". They stay in notes and relationships for the
      lessons.
    - Sources appear only in a References section at the end of the card.
    - Evidence states, conflict lists, "not recorded" messages and altitude/azimuth rows
      are no longer shown. They remain in the API and curation for reviewers.
    - The IAU WGSN origin is a collapsible "Modern name" row below the Arabic content.
  - **Transliteration shown.** `UFUQ_PLAIN_V1`, generated deterministically from the
    curated IJMES form:
    - macrons and dots are dropped;
    - ʿ becomes an apostrophe between two letters and is dropped at a word edge;
    - ʾ is dropped;
    - the first letter is capitalized.
    The IJMES form stays in the curation and as `transliterationScholarly` in the
    artifact. Search folds diacritics, apostrophes, hyphens and Arabic vowel marks.
  - **Look.**
    - Lines are blue (rgba 78, 116, 196) at 0.6 opacity (0.4 dashed for herds and
      areas, 0.85 when selected). The blues follow Stellarium's default constellation
      colours: lines 0.2, 0.2, 0.6 and names 0.4, 0.6, 0.9.
    - Each line stops short of its two stars by 1.25 × the star's drawn radius plus
      0.2° (at least 2 px), after Stellarium Web Engine's `line_truncate` (radius +
      0.2°), so lines never cover the stars.
    - Names (owner's choice, 2026-11-05): figures rgb 159, 194, 241 at 16 px for both
      lines; figures inside a larger one a little darker (rgb 135, 165, 205, 0.85 of each
      channel) at the star-name size; star names grey (rgb 168, 167, 165) at 12 px
      Arabic and 13 px transliteration.
    - Arabic and transliteration use Tajawal (SIL OFL 1.1, bundled via
      `@fontsource/tajawal` 5.3.0) at one weight, 500, so neither is bold. Lesson labels
      use the same font.
    - **Name placement (2026-11-05).** A figure's name sits on its own lines: at the
      point of its lines nearest the centre of its stars (its member star nearest that
      centre when it has no lines), not at the centre itself. The centre of a spread
      figure such as al-Thurayyā al-Ṣūra or al-Asad lies in empty sky, beside another
      figure. Compact figures are placed first because their name has one natural
      place (al-Thurayyā, al-Haqʿa). A name that would overlap one already drawn tries the
      mirror place across its anchor, then right and left of it, then the same places
      at the figure's other line points. If every place is taken it is not drawn.
      Collision boxes cover both lines of text with 8 px either side, so two names
      never read as one phrase. Stellarium Web Engine instead fades overlapping labels
      by priority (`labels.c`); the moving rule is UFUQ's.
    - **Steady names (2026-11-05, owner: names moved on selection and seemed to lag).**
      Placement remembers each name between frames (`apps/web/src/sky/label-placement.ts`),
      following MapLibre GL JS's symbol placement (`src/symbol/placement.ts`):
      - a name first tries the place it had in the previous frame;
      - names fade in and out over 300 ms (MapLibre's default `fadeDuration`); a name
        that must move fades out at its old place while it fades in at the new one;
      - on the first frame, and when coming in from off the screen, a name shows at once.

      Two rules are UFUQ's:
      - a kept place may overlap another name by up to 8 px (Stellarium Web Engine's
        `max_overlap`);
      - a name whose place leaves the screen scrolls away with the sky and returns to the
        same place.

      Selecting a figure therefore moves no name that still fits. On the review-preview
      sky (1400 × 860 px, scripted), name jumps fell:

      | Scenario | Before | After |
      | --- | --- | --- |
      | 120° pan | 155 | 11 |
      | Zoom from 110° to 40° | 74 | 0 |
      | Selecting figures | 10 | 0 |

      Drawing all names costs about 1 ms per frame in Chromium, so drawing speed was
      not the cause of the lag.
    - **Centred names, wide views, al-Jady (owner's review, 2026-11-05).**
      - A figure's name is centred in the middle of its stars, as Stellarium places
        constellation names, when that middle is the figure's own. That is, no other
        figure's lines (or stars, for a figure without lines) come nearer to it than
        the figure's own; the figures around it and inside it do not count. Otherwise
        it sits on its own lines as before. In the review-preview sky, al-Dabaran
        wa-Qilasuhu wa-Kalbahu, Kursi al-Jawza al-Muqaddam, al-Jawza and al-Ayyuq
        wa-Tawabi'uhu are centred; al-Thurayya al-Sura is not.
      - In wide views only the most important or visible figures are named:
        - *guidance figures* (named in one of the 28 cited navigation relationships;
          20 figures) at every field of view;
        - figures whose stars together shine at magnitude 0.5 or brighter at every
          field of view (the combined magnitude is −2.5 log₁₀ Σ 10^(−0.4 m));
        - fainter ones once the field of view is at most 120° × 2^((0.5 − m)/2.5),
          the star-name law (about 1.2 at 100°, 3 at 60°).

        Figures inside a larger one keep the 100° limit as well. These are UFUQ
        display choices.
      - al-Jady is named in bold (Tajawal 700), first, and in every view. It is the
        culture's `guidanceTarget`, a curated, cited field (Ibn Qutayba §170: by
        al-Jady the way and the qibla are found). It is the star UFUQ's routes lead to.
        The explorer reads it from data rather than naming a star in code.
      - Names keep clear of the compass letters on the horizon.
    - **Cards (owner's review, 2026-11-05).**
      - The name in English letters leads and the Arabic script follows, on titles and
        in the lists.
      - The References open on request.
      - A figure or star clicked inside a card is selected and framed: a star at a
        30° field of view at most, a figure filling about 70% of the view.
      - "← Back" returns to the previous card and its view. Picking on the sky or
        searching starts a new trail.
  - **Evidence.** New state `SCHOLARLY_STUDY` (a modern study citing named historical
    sources, e.g. Kunitzsch 1961 on the sea pilots' names). After the second reading
    pass:
    - no record is left at `PRIMARY_TEXT_POINTER`;
    - 18 records (5 figures, 13 stars) remain `COMPILATION_ONLY`, down from 52.
- **Status:** implemented on `REVIEW_PREVIEW` and the synthetic fixture; the curation
  stays `REVIEW_REQUIRED`. The licence reading is UFUQ's and is not legal advice.
- **What code it affects:**
  - `tools/catalogue/src/generate/arabic-sky.ts` (schemaVersion 2, `lineSegments`,
    `plainTransliteration`, artifact version 2);
  - `apps/api/src/sky/sky-service.ts` (references, attribution);
  - `apps/api/src/data/artifacts.ts` (rejects other line rules);
  - `packages/contracts/src/sky.ts` (additive: `about`, `references`,
    `SCHOLARLY_STUDY`);
  - `apps/web/src/explorer`, `apps/web/src/sky` and `apps/web/src/styles.css`.
- **Validation required:**
  - generator tests (verbatim polylines, markers, omitted segments, plain
    transliteration, ASCII card text);
  - API reference tests, web layer tests and the e2e card checks;
  - the owner's review of the licence reading;
  - cultural and educational review of every card text.
- **Linked phase:** sky explorer. The general-knowledge items for the lessons are in
  `docs/references/syntheses/anwa-general-knowledge.md`.

## IMP-011 — Reviewed sky-pattern and guidance content

- **Decision:** Exact helper patterns, Arabic names/labels, memberships, line segments,
  guidance relationships, instructional geometry/explanations, and route content for
  learner-facing lessons.
- **Current choice:** No concrete helper pattern or learner-facing mapping is selected.
  The first reviewed route may use Banat Na'sh or Dhat al-Kursi to reach Al-Jady;
  synthetic IDs may exercise generic interfaces in a technical spike but cannot ship as
  content. **Owner preference (2026-11-01):** research first the Cassiopeia-region
  helper to al-Jady to True North, drawing star knowledge from the anwāʾ literature,
  with greater Banāt Naʿsh as the complementary alternative route for the season when
  Cassiopeia is below the horizon. This orders the research and approves no content.
  The evidence layers, Malaysian-latitude availability, and catalogue coverage are in
  `spikes/PHASE1_ROUTE_SCOPE_CASSIOPEIA_ANWA.md`. The owner-delegated implementation
  decisions there are: helper label al-Kaff al-Khaḍīb (`OLD_ARABIAN`), with
  *Dhāt al-Kursī* as the later scholarly name; greater Banāt Naʿsh as the alternative
  route; and the helper-to-al-Jady line as `MODERN_PEDAGOGICAL`. The Stellarium
  *Arabic (Ancient)* compilation is the primary navigation compilation for the
  `OLD_ARABIAN` layer, verified claim by claim against its cited primary texts. Its
  CC BY-ND 4.0 line figures may be shown only unmodified and attributed (IMP-022);
  lesson guide lines stay `MODERN_PEDAGOGICAL`. Cultural, Arabic, and educational review
  are still required before learner release.
  **2026-11-02:** candidate records exist in `data/curation/` (patterns, guidance,
  routes, scenarios), each `REVIEW_REQUIRED` with source locators. *Dhāt al-Kursī* has
  no Arabic script recorded because no local text verifies it; guide lines are
  `MODERN_PEDAGOGICAL`. See `PHASE2_VERTICAL_SLICE.md`.
- **Status:** unresolved
- **What code it affects:** Curated `SkyPattern`, `GuidanceRelationship`, and
  `LessonRoute` data; scene overlays; assessment targets; lesson/scaffold configuration;
  content fixtures.
- **Validation required:** Applicable cultural/scientific/educational source review,
  stable-ID and relationship integrity, conflict record, verification status, and
  explicit historical-versus-pedagogical classification.

## IMP-018 — Data-driven celestial guidance model

- **Decision:** How patterns, guidance edges, multi-step lessons, and alternative paths
  are represented and selected.
- **Current choice:** Versioned generic `SkyPattern`, `GuidanceRelationship`, and
  `LessonRoute` records form a content graph. Routes can compose helper pattern to Banat
  Na'sh or Dhat al-Kursi, either pattern to Al-Jady, Al-Jady to True North, and True
  North to Qibla. The server selects only routes whose resolved required stars are
  available in the approved scenario; no named pattern is hardcoded as the universal
  entry point.
- **Status:** approved
- **What code it affects:** Catalogue/curation schemas, generated runtime content,
  scenario route selection, lesson renderer, assessment-step orchestration, scaffold
  configuration references, contracts, and fixtures.
- **Validation required:** Schema/referential-integrity tests; ordered-step and
  alternative-path tests; missing-star route exclusion; applicable-scenario filtering;
  review-status enforcement; server-authority and no-special-case dependency tests.
  **2026-11-02:** implemented (`evaluateRouteEligibility`, content validator, API and
  browser tests).

## IMP-012 — Minimal scenario and scoring policy

- **Decision:** Observer/time scenario, eligible lesson route, required-star
  availability, target evidence, supported answer form, and learner/scientific
  tolerances for the first vertical slice.
- **Current choice:** The generic `ObserverPreset` contract selects only
  `umpsa-pekan-faculty-of-computing` for V1 and may be implemented without numerical
  coordinates. Milestone 2D owns its exact reference point, coordinates, Earth model,
  typed height, accuracy, provenance, version and approval artifact before real V1
  execution. **2D.3 (2026-11-01)** records the candidate: the OpenStreetMap Faculty point
  at 3.5466545° N, 103.4273953° E (WGS 84), with an ellipsoidal height of 9.0325 m from
  Copernicus DEM plus EGM2008. Its horizontal accuracy is a derived bound of at most
  2279 m, and its vertical accuracy is unknown. The owner's campus point is a
  cross-check. Approval is `REVIEW_REQUIRED`
  (`data/manifests/observer-umpsa-pekan-v1/`). No production scenario or numeric
  tolerance is selected. The observer/time
  input remains separate from learner-answer and scoring policy; a missing final
  scientific tolerance blocks later acceptance, not implementation start.
  **2026-11-02:** three scenario presets (`REVIEW_REQUIRED`) are curated; star-identity
  steps are scored exactly; the direction step is `MEASURED_NO_TOLERANCE` until a
  tolerance policy is approved and supplied to `measureDirectionAnswer`.
  **2026-11-02 (Phase 3):** a tolerance lives on the reviewed `DirectionTarget` record
  (`learnerTolerance`, inclusive boundary). It is null in real content, and the validator
  refuses a real tolerance without approved review. The synthetic fixture carries an
  invented 10° technical tolerance to exercise the graded path. Set answers
  (`SELECT_ALL_PATTERN_MEMBERS`) are scored by exact set equality, with no partial credit.
  **2026-11-15 (owner decision, chat):** a True North or Qibla answer within 15° counts
  as correct. Both direction records carry it as `decidedBy: PROJECT_OWNER`; the records
  stay `REVIEW_REQUIRED`, so strict execution still fails closed. The validator accepts
  an owner-decided tolerance on a record under review, and a reviewer tolerance only on an
  approved record. The Qibla direction is IMP-023.
- **Status:** unresolved
- **What code it affects:** Scenario/route fixture, route-selection use case,
  assessment-core scoring, API validation, browser interaction, reference tests.
- **Validation required:** Approved sourced scenario and route, complete required-star
  availability, independent expected result, alternative/ineligible-route cases,
  boundary tests, and justified operation/task tolerances.

## IMP-013 — BKT arithmetic boundary

- **Decision:** Shape and update order of the learner model.
- **Current choice:** One standard binary BKT state per KC, observation posterior first
  and learning transition second, implemented in the pure `tutoring-core/src/bkt`
  module.
- **Status:** approved
- **What code it affects:** BKT value types, pure update function, replay records,
  parameter interface.
- **Validation required:** Independently calculated sequences, edge/property tests, and
  deterministic numeric behavior; production parameters are handled separately.
- **Implemented 2026-11-02:** `tutoring-core/src/bkt`. It is compared in
  `test:reference` with the exact-rational `tools/bkt-reference` oracle (136 cases,
  largest residual 6.47e-14) under a per-value first-order forward-error bound (12u per
  posterior, 8u per transition, u = 2^-53, propagated through the update derivative).
  The bound verifies the implementation; it is not a calibration or educational
  tolerance.

## IMP-014 — BKT parameters and adaptive cues

- **Decision:** Production parameters, observation eligibility, threshold, cue content,
  and GUIDED/FADING/INDEPENDENT transition policy.
- **Current choice:** Interfaces and typed decision states may be scaffolded; production
  values and cue semantics are unresolved. **2026-11-02:** the interfaces, validators
  and typed decisions are implemented. Production values travel in the versioned
  `UFUQ_LEARNING_CONFIGURATION` artifact (`data/curation/tutoring/`). It holds only the
  report example parameters (`REPORT_EXAMPLE_NOT_CALIBRATED`) and lists every null policy
  with its owning decision; real lessons therefore run `NON_ADAPTIVE`. The synthetic
  fixture's adaptive policies are invented technical values, not proposals.
  **2026-11-15 (owner instruction, "as the report stated"):** the real configuration is
  now `ADAPTIVE` with the report's values: Table 3-14 parameters, a 0.85 threshold (at or
  above), an update after every scored attempt (§2.5.4; first tries only since IMP-033) and the Table 2-5 responses. The
  implementer's readings are recorded for review: GUIDED, FADING and INDEPENDENT are the
  storyboard's figures 3-5, 3-6 and 3-7; new learners start in FADING (lines without
  names); "repeated" correct answers without hints means two; an incorrect answer below the
  threshold restores the next level of support (UC-103 A1); decisions read the latest
  answer only. New cues: `FIGURE_LINES`, `FIGURE_NAMES`, `CARDINAL_MARKS`,
  `QIBLA_ARC_FULL` and `QIBLA_BEARING_TEXT`. The artifact stays `REVIEW_REQUIRED`
  (`PHASE4_LESSONS_ACCOUNTS_PERSISTENCE.md`).
- **Status:** unresolved
- **What code it affects:** BKT configuration, the `tutoring-core/src/adaptive-policy`
  module, lesson cues, mastery display, and model-policy tests.
- **Validation required:** Approved worked sequences, sensitivity results, complete
  observation decision table, and cue/state transition fixtures before Phase 3
  acceptance.

## IMP-015 — Persistence transaction model

- **Decision:** Atomic submission and retry architecture.
- **Current choice:** MySQL/InnoDB transaction with immutable scenario, request
  fingerprint, stored canonical result, attempt/model/scaffold record, monotonic per-KC
  revision, fixed lock order, and bounded recognized retries.
  **2026-11-15 (implemented):** the frozen profile is MySQL 8.4.9 LTS, InnoDB, utf8mb4,
  UTC sessions and READ COMMITTED attempt transactions. Each transaction locks the
  skill's mastery row, checks its revision, updates it and inserts the attempt. Migrations
  live in `apps/api/src/persistence/migrations.ts`. The integration suite is active (real
  MySQL in CI as a service container). Request fingerprints and replay of matching retries
  are not built yet.
- **Status:** approved
- **What code it affects:** API use case, persistence ports/adapters, schema/migrations,
  integration tests.
- **Validation required:** Freeze the exact MySQL profile before Phase 4 acceptance and
  demonstrate rollback, duplicate, mismatch, cold-start, stale, deadlock, and concurrent
  ordering cases against that profile.

## IMP-016 — Development identity boundary

- **Decision:** How pre-authentication phases exercise API workflows.
- **Current choice:** A local fixture identity adapter may be used for non-production
  technical work and must be excluded fail-closed from production artifacts.
  **2026-11-02:** `apps/api/src/learners/development-learners.ts` is an in-memory
  register with no personal data. It is composed only with `enableDevelopmentIdentity`
  (`UFUQ_ENABLE_DEVELOPMENT_IDENTITY=1`, set by `test:e2e` and `preview:review`).
  Without it, lesson creation fails closed with `DEVELOPMENT_IDENTITY_DISABLED`.
  **2026-11-15:** accounts now exist (IMP-017). Learner ids `u-<id>` go to MySQL and
  `dev-learner-*` ids stay in memory. The development identity remains opt-in for tests
  and the review preview.
- **Status:** provisional
- **What code it affects:** API composition root, development configuration, build
  guards, early E2E fixtures.
- **Validation required:** Production-mode build and route tests prove the adapter and
  bypass capability are absent before Phase 4/5 acceptance.

## IMP-017 — Production account policy

- **Decision:** Registration/enrollment, identifier, recovery, MFA, session lifetimes,
  revocation, and privileged capabilities.
- **Current choice:** Ports and capability types may be scaffolded; production policy is
  unresolved.
  **2026-11-15 (provisional implementation, owner review):**
  - learners register themselves; administrators are created only from the command line;
  - scrypt at the OWASP minimum (N = 2^17, r = 8, p = 1);
  - passwords of 8 to 64 characters with no composition rules (OWASP ASVS 5.0 V6.2);
  - a 15-minute lock after five consecutive failures (the report asks for a temporary
    lock without numbers);
  - 8-hour HttpOnly, SameSite=Strict session cookies whose tokens are stored hashed.
  Recovery, MFA, a common-password list and deployment security remain open.
- **Status:** unresolved
- **What code it affects:** Authentication/session adapters, account schema, routes,
  authorization and security tests.
- **Validation required:** Approved policy plus threat-model, session, authorization,
  IDOR, recovery, rate-limit, and production fixture-exclusion tests before account or
  deployment readiness.

## IMP-019 — Runtime validation ownership

- **Decision:** Where untrusted serialized data and HTTP payloads are validated.
- **Current choice:** `catalogue-schema` may provide framework-free runtime schemas and
  validators from its `catalogue`, `content`, and `artifact` modules. `contracts` may
  provide framework-free validators beside versioned DTOs. Domain entities, database
  rows, React props, application services, and human curation source records remain in
  their owning layers. No validation library is selected until Phase 1 introduces a
  real validator and can justify its size, API, maintenance, and cross-runtime support.
- **Status:** approved
- **What code it affects:** Trust-boundary parsing, catalogue/content artifact loading,
  API request/response validation, package dependencies, and schema tests.
- **Validation required:** Invalid/unknown input tests, web/API agreement on serialized
  DTOs, framework-free package checks, and one documented dependency decision before a
  validator library is added. **2026-11-02:** hand-written framework-free validators
  (`validateArtifactEnvelope`, `validateLessonContent`, lesson request parsers); no
  validator library added. **2026-11-02:** `lesson.v2` parsers (learner, session purpose,
  set answers, bounded untrusted telemetry) and `tutoring-core`'s configuration
  validators, still without a library.

## IMP-023 — Qibla direction model and destination

- **Decision:** How UFUQ computes the Qibla for a scenario observer, and which destination
  coordinate it uses.
- **Current choice (2026-11-15):** the spherical initial great-circle bearing, clockwise
  from True North in [0°, 360°) (report NFR-2; the Qibla geodesy synthesis already named
  the spherical model as the runtime choice). Degenerate geometry (coincident, antipodal,
  observer at a pole, invalid) has no direction and is reported as such. The destination
  candidate is OpenStreetMap way 103914569, Nominatim centroid 21.4225079° N, 39.8261890°
  E (WGS 84, footprint about 8 m, accessed 2026-11-15). It is cross-checked against
  Wikipedia's "Kaaba" coordinates and the Federal Territory Mufti's 291°–293° range for
  Malaysia. UMPSA Pekan gives 292° 07′ 15″. An independent standard-library oracle
  (`tools/qibla-reference`) checks ten cases in `test:reference`.
- **Status:** provisional (AST-005 still needs the named Ilm al-Falak reviewer and the
  Malaysian comparison authority).
- **What code it affects:** `packages/astronomy-core/src/qibla`, the `direction-qibla`
  record, lesson scoring and the walkthrough.
- **Validation required:** reviewer approval of the coordinate and model, and a
  comparison with JAKIM or the Pahang Mufti Department for the UMPSA point.

## IMP-024 — Taught walkthrough and lessons on the Arabic sky

- **Decision:** How a lesson teaches before it assesses, and what the learner sees.
- **Current choice (2026-11-15, owner request):** each route has walkthrough frames
  (`LessonRoute.walkthrough`): figures and stars of the Arabic sky culture, the route's
  patterns, its guide lines, True North and the Qibla. Frames below the horizon are
  skipped. The camera turns to each frame (steadily since IMP-031), and lines are drawn
  progressively as it arrives. A
  walkthrough has its own star handles and is never scored. Assessment cues use the same
  culture's lines and names, so the lesson sky looks like the explorer.
- **Status:** provisional (EDU-002 and cultural review of the frame texts).
- **What code it affects:** `catalogue-schema` content model, `lesson-service.ts`,
  `POST /api/v2/walkthroughs`, `apps/web/src/lesson`, `apps/web/src/sky/steady-pan.ts`.
- **Validation required:** educational review of the frame sequence and texts.

## IMP-025 — Find-it tasks are answered by pointing the circle

- **Decision:** How a learner answers "find this figure or star".
- **Current choice (2026-11-15, owner request):** no list or multiple choice. The learner
  navigates the sky (mouse drag, wheel, arrow keys) until the circle at the centre of the
  view is on the answer and confirms. The client sends the circle's place (`SKY_POINT`:
  azimuth, altitude, field of view); the server decides. The answer is correct when the
  nearest star of the target pattern lies within the circle's angular radius. The circle's
  radius is 4% of the field of view (`POINT_CIRCLE_RADIUS_SHARE`, shared by the drawn
  circle and the scoring, so what is seen is what is scored). The reported field is clamped
  to 2°–120°, so the circle is at most 4.8° and zooming in demands a more exact answer.
  Select-every-member tasks (synthetic fixture only) keep their list. A wrong answer gives
  no distance, only the instruction to look again.
- **Status:** provisional. The 4% share is the implementer's choice; the owner or the
  educational reviewer may change it (one constant).
- **What code it affects:** `assessment-core` (`scorePointedLocation`), the `SKY_POINT`
  contract, `lesson-service.ts`, `LessonView.tsx`, route prompts.
- **Validation required:** educational review of the circle size per task.
- **Trade-off:** the accessible star list is gone for these tasks. The arrow keys and the
  Enter key still work, but a screen-reader learner has no list of star positions.

## IMP-026 — The learning path: six phases, accurate guides, a phase list without scores

- **Decision:** How lessons are ordered for a new learner and how progress is shown.
- **Current choice (2026-11-29, owner request):** six phases (`LEARNING_PATH.md`): the
  turning sky (KC-03), Banāt Naʿsh (KC-01), Dhāt al-Kursī (KC-02), True North (KC-04), the
  Qibla (KC-05) and the whole way (all five). Each phase names its routes, its ring skills
  and the scenarios it is practised in (`data/curation/learning-path/learning-path.v1.json`,
  `LessonContentPayload.learningPath`). A request may name a `phaseId`; the server then
  chooses only among that phase's routes. Without one, the last phase decides (the whole
  way), so earlier behaviour is kept. A phase opens a randomly chosen worked example. The
  phase list (explorer and, compact, beside every walkthrough and lesson) shows the phases
  in order and marks the current one, with no scores (owner request, 2026-11-29); it can be
  hidden and offers the next phase. `ringSkillIds` remains the phase's skill list. Since
  2026-11-30 each phase has a segmented skill ring (below).
  - Phase 1 uses the new `SKY_MOTION` frames: an orthographic globe without ground turning
    about the pole, stars rising in the east and setting in the west, and the sky turning
    around al-Jady. The turning is a display rotation about the observer's pole axis
    (`apps/web/src/sky/sky-turn.ts`, one day in 24 or 40 seconds). Horizon items (the
    compass ring, the Qibla line) stay fixed. No answer depends on it.
  - Walkthrough texts may use placeholders (`{place}`, `{latitude}`, `{jadyAltitude}`,
    `{jadyPoleOffset}`, `{jadyNote}`, `{helpersTonight}`, `{qiblaBearing}`,
    `{qiblaTurn}`, `{qiblaWestOfNorth}`). The server fills them from the scenario's observer and computed
    directions, so no text states a value of another place. Unknown placeholders fail
    content validation.
  - Eleven Pekan instants span five greater Banāt Naʿsh and six Chair-region skies.
    The API validates the actual sky and the phase’s preset list. A new learner-facing
    assessment requests `varyScenario` and draws among eligible nights. The store
    prefers a different night from the learner’s immediately preceding issue, including
    parallel starts. The worked example is the last choice. A retry keeps its sky.
  - Tracing uses the existing attributed anwāʾ figures around the helper. The camera
    frames each complete figure individually. An optional figure with a missing member
    or a member on/below the geometric horizon is skipped. Only the authored guides draw
    connections between figures. The capstone can ask for the sole complete helper
    without revealing its name. [Curriculum, citations and worked examples](LEARNING_PATH.md)
  - **Accurate guides and obvious stars (2026-11-29, owner request).** Every guide is one
    unbent great circle from bright stars of this sky culture, clipped at the horizon:
    - Banāt Naʿsh: `STRAIGHT_RATIO_EXTENSION` Merak → Dubhe, 5.3 gaps (its closest approach
      to al-Jady, 1.9°), five gap marks (`GUIDE_RAY`).
    - Dhāt al-Kursī: `CONVERGING_STROKES_EXTENSION` (`GUIDE_CONVERGENCE`): β→α and ε→δ Cas
      extended until they cross, then one ray through γ Cas for five crossing-to-γ gaps (ends
      0.7° from al-Jady). It replaces the γ Cephei line, which used a faint star outside the
      figures. No two-star line within the zigzag passes within 5° of al-Jady.
    - Phase 4 adds walkthrough-only `BACKUP_DIRECTION` frames for a learner facing the wrong
      way: al-Naẓm's leading star (Mintaka) straight down to due east or west (shown while
      it is up and at most 60° high; the text names the side and the turn to north), and
      the cross of al-Shamārīkh (γ → α Cru, 4.5 bar lengths) to the south horizon. They use
      display positions and are never scored. Suhayl stays as the southern landmark.
    - `FIGURE_TURNING` frames show each helper and its guide turning around al-Jady, so the
      rotation of the sky is taught with each helper, not only in phase 1.
    - Companion landmarks that are faint or not needed to find north were removed from the
      walkthroughs (they remain in the explorer). Learner text no longer carries section
      numbers or notes about where a line comes from; guide frames are titled "From
      <figure> to al-Jady" and leave out the figure name already given.
  - **Turning figures and nightly paths (2026-11-30, owner request).** Wherever a figure's
    place matters the sky turns (`motion: POLE_TURNING`), so no position is taught as if it
    held all night:
    - Helper phases teach the guide on a still sky, then `FIGURE_TURNING` (with `pathHip`:
      Dubhe, γ Cas). The Phase 4 `BACKUP_DIRECTION` frames and Suhayl (`CULTURE_STAR` with
      `dailyPath`) turn and are no longer skipped when their star starts below the horizon.
    - New `DAILY_PATH` overlay: the star's circle about the pole (fixed while the sky turns)
      with server-computed rising and setting azimuths and highest point (`nightlyPath` in
      `lesson-service.ts`). New placeholders `{pathRises}`, `{pathSets}`, `{pathHighest}`,
      `{pathHours}`, `{pathNow}` replace `{equatorStarSide}`/`{equatorStarTurn}`.
    - While turning, rays keep their whole length and the renderer cuts every line exactly
      at the horizon. `VERTICAL_TO_HORIZON` may carry `maximumAltitudeRadians` (recomputed
      straight down from the turning star) and `GUIDE_RAY` `minimumAltitudeRadians`
      (`RAY_TO_SOUTH_HORIZON.minimumAltitudeDegrees` = 8 for α Cru, where the line stays
      within about 11° of south; it reaches about 24° near rising or setting).
    - The walkthrough pauses without resetting and offers "Back to tonight". Phase 1 texts
      add how to tell rising from setting outdoors.
  - **Phase rings and turning speed (2026-11-30, owner request).** The hours-passed label is
    removed (its changing width moved the panel), and a Slow / Normal / Fast choice (0.5×,
    1×, 2×) sets the turning speed, remembered on the device, Slow under reduced motion.
    The phase list shows a segmented ring per phase: one segment per assessed skill (not
    yet, finished = at least one correct answer, mastered = the server's threshold
    decision), with named skills, tooltips, an accessible name and a legend, and no
    percentages. `ringSkillIds` must now equal the skills of the phase's route steps (Phase
    2 KC-01 + KC-03, Phase 3 KC-02 + KC-03, Phase 5 KC-04 + KC-05); the learning-path
    curation adds `skillLabels` (`DatasetSummaryV2.skillLabels`), and
    `SkillProgressV1.meetsMasteryThreshold` carries the server's decision.
    [Phase rings](LEARNING_PATH.md#phase-rings)
      [Turning figures](LEARNING_PATH.md#turning-figures-and-nightly-paths)
  - Phase 1 is `phaseKind: 'ORIENTATION'` (no steps; its end opens the next phase and records
    completion through `POST /api/v2/phases/:phaseId/complete`, MySQL migration 2). It has
    Pause/Resume, Compare another time and two unscored predict-and-reveal prompts.
  - The ten active Pekan nights are 1.58–2.22 h of sidereal time apart per helper (5 + 5).
    `helperRouteId` and `skyBucket` are recorded with each attempt for analysis.
- **Status:** provisional (EDU-002; educational and cultural review of the phase texts).
- **What code it affects:** `catalogue-schema` content model and validator, the content
  generator, `lesson-service.ts` (phase route choice, placeholders, `SKY_MOTION` and
  `FOUR_DIRECTIONS`, `FIGURE_TURNING` and `BACKUP_DIRECTION` frames, guide overlays),
  `lesson.v2` (`phaseId`, `learningPath`, `motion`, `observerLatitudeDegrees`,
  `GUIDE_RAY`, `GUIDE_CONVERGENCE`), `SkyCanvas` (`turn`), `overlay-layers.ts`,
  `WalkthroughView`, `LessonView`, the phase list (`LearningPathSidebar`).
- **Validation required:** educational review of the order, texts and scenarios; a further
  observer needs its own sourced observer record before its scenarios exist.

## IMP-027 — Review an answer before moving on

The full Phase 5 preview separates example, practice, feedback and round summary.
The server may return an optional `StepFeedbackV2.acceptedStarHandle` only for a
correct pointing answer, using the scorer's accepted star and the existing
lesson handle map. No target is added to misses or future questions. No scoring,
timing, BKT, replay or database rule changes. The learner sees skill names and
results. The synthetic fixture retains diagnostic controls and model trace.
The path suggestion is advisory and does not grant phase completion. See
[design evidence and limits](LEARNING_PATH.md#design-evidence-and-limits).
Educational review remains open.

## IMP-028 — Account progress and a persistent learning path

This revises IMP-026 and IMP-027 in the full preview. The phase order, five KCs,
mastery policy and scoring stay unchanged. The server no longer issues prediction
questions in the walkthrough. Existing optional catalogue fields remain readable.
The sidebar distinguishes finished phases from mastered skills. Its sequence and
review suggestion are described in [the learning path](LEARNING_PATH.md).

The existing orientation endpoint accepts orientation IDs only. For an explicit
assessed phase, the server attaches the phase ID to the final advancing attempt.
The MySQL adapter writes the phase completion in the same transaction as that
attempt and BKT state. Legacy closed sessions with at least one attempt also
contribute to the account view when the recorded dataset, route and scenario
identify a unique phase. No historical rows or BKT parameters are rewritten.
This is local preview functionality. Educational validation remains open.

## IMP-029 — Cities, a live sky and random nights

Owner request, 2026-12-27. The learner chooses a city and either the sky at this moment
or a random dark night. Choosing a date is removed from the learner's screens.

- `data/curation/places/places.v1.json` holds 27 cities with cited coordinates (GeoNames,
  CC BY 4.0; the UMPSA point from OpenStreetMap). A city south of 3° N is refused: al-Jady
  does not rise clear of the horizon there, so the lessons cannot be followed.
- `TeachingSkyPolicyV1` (`packages/astronomy-core/src/profile/teaching-sky.ts`) uses the
  ScientificProfileV1 route with two stated simplifications, because Earth-orientation
  values do not exist for future nights: UT1 = UTC (below 13.5 arcsec) and no polar motion
  (below about 0.6 arcsec). A test compares it with the strict profile over the whole star
  field and requires less than 20 arcsec. It covers 2020 to 2035.
- It is refused for the strict `SCIENTIFIC_PROFILE_V1` scope, and its results are display
  and teaching values, not reference evidence.
- `POST /api/v2/nights` issues a night. Its identifier is then used as the scenario of a
  sky, walkthrough or lesson. The server decides whether a live sky suits a phase.
- **Validation required:** review of the city list and of the policy.

## IMP-030 — Teaching in plain words, still poses and answers shown in the sky

Owner request, 2026-12-27. It revises the walkthrough texts and visuals of IMP-024 and
IMP-026, the review of an answer in IMP-027 and the suggestion order in IMP-028. The phase
order, the five KCs, scoring, BKT and the learning configuration are unchanged.

- Lesson and hint texts contain no degree numbers
  ([wording](LEARNING_PATH.md#teaching-in-words-a-person-can-use-outdoors-imp-030)).
- The Phase 4 backups are still pictures at the hour they describe, and east is told from
  west by the orange and blue-white stars of al-Jawzāʾ.
- New overlays: `FIGURE_HIGHLIGHT`, `STAR_CALLOUT` and `HORIZON_MARKS`. Step marks on
  guide rays are removed from the contract. A highlight may use the curated guide pattern
  of the same stars; the compilation's lines stay as published under it (IMP-022).
- A correct answer returns the found figure or line. After several misses the same is
  returned as help (`revealed`). It is never sent before that.
- Next always opens the following phase. Practice is offered beside it.
- Learner screens hide data, scope, status and model trace.
- The interface shows one plain-letter spelling of Arabic names, by the rules of
  `UFUQ_PLAIN_V1`. References keep their printed spelling.
- **Validation required:** educational, Arabic and cultural review of the texts.

## IMP-031 — Steady motion, plain phases and resetting progress

Owner request, 2026-12-27, after trying IMP-029 and IMP-030. It replaces the camera flights
of IMP-024 and the drawn path of IMP-030. Scoring, BKT and the learning configuration are
unchanged.

- The sky is only ever seen turning westward. Another moment is shown by a short fade, never
  by turning back to it. The camera pans at one speed (`steady-pan.ts`).
- Lines are drawn on the graphics card with the stars' own projection (`line-geometry.ts`),
  so they cannot separate from their stars. The shared projection no longer uses
  `acos(-z)`, which lost enough digits to move stars by pixels in narrow views.
- Glows, the text outline on every name and the lit path drawing are removed. The explorer
  page is not redrawn while the sky is dragged.
- Lesson texts name the city wherever a fact depends on it.
- Lines, Names and Ground are labelled icon buttons on the sky again.
- The phases are a plain list whose rows, and the whole column, collapse.
- A signed-in learner can reset their own progress: `DELETE /api/v2/progress` deletes their
  mastery rows, sessions, attempts and finished phases in one transaction and logs
  `PROGRESS_RESET`. The account and its log stay. Administrators still cannot change learner
  records (report UC-105). Aggregate analytics no longer count the deleted answers.

## IMP-032 — Mastery without help, phase circles and moving backups

Owner request, 2026-12-27, after trying IMP-031.

- **Mastered needs an unaided pass.** `isSkillMastered` requires the BKT threshold and a
  correct newest first try issued as INDEPENDENT. `supportToIssue` issues a phase question
  without help after a correct first try, and returns to the IMP-014 policy after a miss.
  The issued support is stored with the learner. BKT parameters, the threshold and the
  learning configuration are unchanged. Lessons without a phase keep the plain policy.
- Phase 6 prefers the helper the learner has not mastered, so both can be reached.
- **A figure's line counts.** A pointed answer is correct on a star or on a line of the
  figure, with the same tolerance. The figure is then lit; only a single-star question
  marks a star.
- Phases are circles (not started, finished, mastered). The column collapses to the circles
  by a button at its bottom. Notices about daytime stand at the bottom middle of the sky.
- Heights are a share of the sky, not hand widths. Every Qibla step names the city.
- "The two helpers take turns" lights both helpers. The repeated al-Jady steps are removed.
- Al-Naẓm, the southern cross and Suhayl each get a moving step after the still ones
  (`FIGURE_POSE` with `turning`, motion `FIGURE_ACROSS`), from rising to setting only.
- **Report impact:** the mastery rule and the support order extend report sections on the
  BKT threshold and scaffolding and must be described there.
- **Validation required:** educational review of the rule; it is a design choice, not a
  calibrated one.

## IMP-033 — Evidence across lessons, four plain lines and the administrator's area

Owner request, 2026-12-27, after trying IMP-032. It replaces IMP-014's "update after every
scored attempt" and the letters of the Qibla step.

- **One question is one piece of evidence.** Only the first try at a question changes the
  estimate. A retry after feedback, or after the answer was shown, is stored with
  `RETRY_NOT_INDEPENDENT_EVIDENCE` and changes nothing. Before, copying a shown answer
  raised the skill. This follows usual knowledge-tracing practice.
- **A later question also speaks about the skill it builds on.** When a lesson's first
  question starts from something an earlier lesson taught (facing north starts from
  al-Jady), the answer also updates that earlier skill. The link is read from the route's
  guidance relationship, not from a name in code. `posteriorOfPrerequisite` is Bayes' rule
  with both skills needed: P(correct | known) = p₂(1 − S) + (1 − p₂)G and
  P(correct | not known) = G. The weaker skill takes most of the blame. No new parameter,
  and no learning transition.
- It counts only on a first try. A miss counts unless full help was given; a correct answer
  counts only without help. Later steps of a lesson have no such link, because the lesson
  has just asked for and shown what they start from.
- Both skill rows and the attempt are written in one transaction, locked in skill order,
  and both revisions are checked. The trace records the change as `prerequisite`.
- **One slip.** A single miss right after a pass does not take Mastered away while the
  estimate stays at the threshold (report table 2-5). A second miss does, and so does a
  fall below the threshold. A mastered skill keeps being asked without help.
- **Four plain lines.** The Qibla question starts at True North in a wide view, with four
  identical lines at north, east, south and west and no letters, with or without help
  (`directionLines`). Help there means the star figures and the hint in words.
- **Administrators do not learn.** An administrator sees only Accounts and System analysis,
  and the API refuses them lessons, progress and phases. Accounts: block, unblock, unlock,
  sign out, new password (`/api/v2/admin/accounts`), each logged as `ADMIN_*`. Not on their
  own account, no deletion, and no view of one learner's answers. Migration 3 adds
  `app_user.blocked_at`. System analysis stays read-only and counts Mastered the same way
  as the learner's page.
- **Migration of learners:** learning configuration 4 and cue configuration 3 have a new
  hash, so skill estimates start again. Finished phases and stored answers stay.
- **Report impact:** the update rule ("after every assessment attempt"), the independence of
  the skills (section 2.5.5) and the administrator use cases must be described as built.
  See DEV-015 and DEV-016.
- **Validation required:** educational review. The values stay `REVIEW_REQUIRED`.

## IMP-034 — Phone view, the open bier and help named for each skill

Owner request, 2026-12-28, after trying the hosted app on a phone.

- **Stars follow the zoom.** `zoomFactor` in `star-appearance.ts` scales star discs, heavy
  lines, line gaps, discs and rings with the square root of the map scale, between 0.45 and
  1.3, and dims faint stars in wide views. It is presentation only and changes no star
  data, picking or scoring.
- **Words off the sky.** On a phone the note about a replaced night is a closed line in the
  lesson panel ("Shown on a random night"), not text over the stars.
- **The bier stays open.** The lesson pattern of Banāt Naʿsh al-Kubrā (content version 2) no
  longer joins star 008 to star 010, so the taught figure has the same six lines as the
  explorer's compilation figure. That side is no longer accepted as a line of the figure when
  a learner points at it; all seven stars still are.
- **Help is named for each skill.** The server already decides support for each skill
  (IMP-032). The end of a round said "Now without help" when any one skill was ready, while a
  missed skill still came with lines. It now says so only when every skill of the phase comes
  without help, and otherwise lists which come with and without. The support rule, the BKT
  values and the learning configuration are unchanged.
- **Validation required:** educational and cultural review, as for the records it changes.

## IMP-035 — One quick review of an earlier figure

Owner request, 2026-12-28. The two helper figures were asked in their own phase and then only
in Phase 6, which asks for one of them in a round. The other skills already come back often.

- **Where.** A phase whose questions never ask for a figure opens its round with one question
  on a figure taught earlier (`quick-review.ts`, read from the path data: Phases 4 and 5).
  Phases 3 and 6 ask for a figure themselves and get no extra question.
- **Its own night.** The review is a lesson of its own with one step, returned as
  `LessonSessionV2.review`. Finding the figure in the same sky would show where north is, and
  the next answer would then say less about facing north.
- **Which figure.** Only one the learner has tried. First one whose next question still needs
  help, then one not mastered, then a mastered one, the longest ago first. A mastered skill is
  checked once in a phase, not in every round.
- **Help.** The rule of IMP-032, unchanged: without help after a correct first try, with lines
  after a miss. Its answer is ordinary evidence for its own skill (IMP-033) and can take
  Mastered away. It never finishes a phase, holds one back or adds a ring segment.
- **What the learner is told.** The question is headed "Quick review". The end of the round
  lists a review that will come back with help, and "Now without help" is not offered then.
- **Phase 6 takes turns.** With both helpers mastered, or neither, the one asked longest ago
  comes next.
- No BKT value, threshold or learning configuration changed. Attempts carry
  `reviewInPhaseId` in the stored trace. Preset reviewer scenarios get no review.
- **Not decided:** a review after some days. The model has no forgetting, and the interval is
  an owner or supervisor decision.
- **Evidence and limits:** spacing and mixed practice are supported in other subjects
  ([Cepeda and colleagues](https://pubmed.ncbi.nlm.nih.gov/19076480/),
  [interleaved mathematics trial](https://ies.ed.gov/ncee/wwc/Study/88770)). No study of star
  figures was found, so its use here is a design choice.
- **Report impact:** the assessment flow must describe the review question.
- **Validation required:** educational review.
