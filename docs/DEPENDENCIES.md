# Scaffold dependencies

All versions are exact in workspace manifests and `package-lock.json`. Phase 0 adds no
database client, authentication library, astronomy engine, catalogue client, BKT
library, analytics SDK, or deployment dependency.

## Production dependencies

| Dependency | Workspace | Why it is present |
|---|---|---|
| `react` 19.2.8 | `apps/web` | Approved component/UI runtime for the browser application and health screen. |
| `react-dom` 19.2.8 | `apps/web` | Mounts the React application in the browser DOM. |
| `three` 0.185.1 | `apps/web` | Approved future 3D rendering adapter dependency; no scene or astronomy behavior is implemented yet. |
| `@react-three/fiber` 9.6.1 | `apps/web` | Approved React integration layer for Three.js; installed now to pin the scaffold boundary, but not used for a lesson or scene yet. |
| `express` 5.2.1 | `apps/api` | Approved HTTP adapter used only for the minimal `/health` endpoint. |

Internal `@ufuq/*` entries are local workspace links, not third-party production
packages. They encode the approved eight-workspace dependency direction checked by
`npm run boundaries`. `tutoring-core` has no internal workspace dependency;
`assessment-core` depends only on `astronomy-core`; `tools/catalogue` depends only on
`catalogue-schema`; and applications consume only their approved pure packages.

No runtime schema library is present. `contracts` and `catalogue-schema` currently
contain types/empty boundaries and are permitted to add framework-free validators. A
schema dependency is postponed until Phase 1 implements a real validator and records
why the selected library is preferable to a small local parser or another candidate.

## Independent Python reference environment

`tools/astronomy-reference` is not an npm workspace and has no dependency on a
production package. Its `pyproject.toml` intentionally installs no library during this
migration. Phase 1 must select and pin Python, Astropy, and any reference-data
dependencies in a separate reproducible environment before the oracle produces a
fixture. This keeps the scientific oracle independent and avoids claiming an
unvalidated version choice now.

## Development dependencies

- TypeScript and Node/React/Express type packages provide strict compilation.
- Vite and its React plugin build/serve the web scaffold.
- ESLint, TypeScript ESLint, React Hooks/Refresh plugins, and Prettier enforce source
  quality and formatting.
- Vitest and Supertest test the API health surface without opening a network port.
  Separate unit, reference, and integration Vitest configurations prevent inactive
  scientific/database suites from being reported as passed.
- Playwright runs the real-browser web/API smoke test and, since 2026-11-02, the
  synthetic lesson journey.
- `@types/three` 0.185.4 (exact) supplies the Three.js declarations for the R3F scene
  added in Phase 2. It is a type-only dev dependency matching `three` 0.185.x.

## Phase 1/2 implementation notes (2026-11-02)

- No astronomy library was added. `astronomy-core` is UFUQ-owned TypeScript derived
  from IAU SOFA 2023-10-11 and IERS Conventions (2010) software, under their licences.
- No runtime validation library was added; validators are framework-free code in
  `contracts` and `catalogue-schema` (IMP-019).
- The Python reference environment is unchanged (`uv.lock`); PyERFA now also serves the
  post-implementation ScientificProfileV1 reference.

## Phase 3 notes (2026-11-02)

- No npm dependency was added. BKT, observation semantics and the scaffold policy are
  UFUQ-owned code in `packages/tutoring-core`; property tests use a seeded in-repo
  generator (mulberry32) instead of a property-testing library.
- `tools/catalogue` gained the internal edge to `@ufuq/tutoring-core` (validators only).
- `tools/bkt-reference` uses only the CPython standard library (`fractions`, `decimal`,
  `random`, `json`, `hashlib`), so it needs no lock file. It runs with the uv-managed
  CPython 3.14.6 already pinned for the astronomy reference.
- pyBKT (EDM 2021) is a candidate calibration tool for BKT-002 only if participant data
  and ethics later permit; it is not a dependency.

## Learner interface notes (2026-12-27)

Exact versions, all in `apps/web`:

- `radix-ui` 1.10.1 (MIT): accessible dialogs, popovers, menus, switches and toggles.
- `vaul` 1.1.2 (MIT): the bottom sheets on a phone.
- `cmdk` 1.1.1 (MIT): the searchable city and star lists.
- `lucide-react` 1.96.0 (ISC): icons.
- `@fontsource-variable/readex-pro` 6.0.1 (OFL-1.1): the interface typeface, which has
  Latin and Arabic letters.

The styling stays in UFUQ's own `styles.css`.
