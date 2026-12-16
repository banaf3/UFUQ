// Run from the repository root after tsc -b. Publish only apps/web/dist/demo.
import { writeFile, rename } from 'node:fs/promises';
import { build } from 'vite';
import { createDatasets } from '../apps/api/dist/app.js';
import { bindSkyCulture, SkyService, artifactAccepted } from '../apps/api/dist/sky/sky-service.js';
import {
  biasPrecessionNutationMatrix,
  cipCoordinatesFromMatrix,
  cioLocatorIau2006,
  celestialToIntermediateMatrix,
} from '../packages/astronomy-core/dist/astrometry/precession-nutation.js';

const datasets = createDatasets({ enableReviewPreview: true });
const real = datasets.get('profile-v1-umpsa-pekan');
const { dataset: d } = real;
for (const artifact of [d.skyField, d.skyCulture, d.arabicSky, d.observer, d.content]) {
  if (!artifactAccepted(artifact, 'REVIEW_PREVIEW'))
    throw Error('Unavailable preview data: ' + artifact.artifactId);
}
const rows = d.skyField.value.stars;
const indices = new Map(rows.map((s, i) => [Number(s.starId.slice(4)), i]));
const names = bindSkyCulture(d, 'REVIEW_PREVIEW', (hip) => indices.get(hip));
if (!names.culture || !names.arabicNames.some((n) => n.guidanceTarget))
  throw Error('Missing Arabic sky');
const observer = d.observer.value;
const scenarios = d.content.value.scenarios.map(({ label, utc }) => ({ label, utc }));
const demo = datasets.get('synthetic-technical');
const service = new SkyService(datasets);
const fixtures = demo.dataset.content.value.scenarios.map(({ label, scenarioId }) => ({
  label,
  sky: service.view({
    datasetId: demo.datasetId,
    executionScope: 'SYNTHETIC_TECHNICAL_FIXTURE',
    scenarioId,
  }),
}));
// Mid-month IAU 2006/2000A matrices. Only the display approximation uses UTC for TT.
const matrices = Array.from({ length: 72 }, (_, i) => {
  const jd = 2440587.5 + Date.UTC(2025, i, 16) / 86400000;
  const { x, y } = cipCoordinatesFromMatrix(biasPrecessionNutationMatrix(2451545, jd - 2451545));
  return celestialToIntermediateMatrix(x, y, cioLocatorIau2006(2451545, jd - 2451545, x, y)).flat();
});
const catalogue = {
  ...names,
  matrices,
  scenarios,
  fixtures,
  pekan: {
    label: 'UMPSA Pekan',
    latitudeDegrees: observer.geodeticLatitudeDegrees,
    longitudeDegrees: observer.geodeticLongitudeDegrees,
  },
  credits: [
    real.attributions[0],
    real.attributions[1],
    real.attributions[3],
    names.culture.attribution,
    'Modern names and etymologies from IAU WGSN, IAU Catalog of Star Names (CC BY).',
  ],
  stars: {
    count: rows.length,
    ids: rows.map((s) => s.starId),
    visualMagnitudes: rows.map((s) => s.visualMagnitude),
    colorIndices: rows.map((s) => s.colorIndexBV),
  },
  coordinates: rows.flatMap((s) => [
    s.rightAscensionRadians,
    s.declinationRadians,
    s.muAlphaStarMasPerYear ?? 0,
    s.muDeltaMasPerYear ?? 0,
  ]),
};
const out = 'apps/web/dist/demo';
await build({
  root: 'apps/web',
  base: './',
  publicDir: false,
  build: { outDir: 'dist/demo', rollupOptions: { input: 'apps/web/demo.html' } },
});
await rename(out + '/demo.html', out + '/index.html');
await writeFile(out + '/sky.json', JSON.stringify(catalogue));
console.log(
  rows.length,
  'stars',
  names.culture.figures.length,
  'figures',
  scenarios.length,
  'Pekan skies',
  fixtures.length,
  'fixtures',
);
