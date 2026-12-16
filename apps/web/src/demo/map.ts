import type { SkyViewV2 } from '@ufuq/contracts';
import { applyTurn } from '../sky/sky-turn.js';

export interface Catalogue extends Pick<SkyViewV2, 'culture' | 'arabicNames' | 'modernNames'> {
  matrices: number[][];
  coordinates: number[];
  stars: Omit<SkyViewV2['stars'], 'enu'>;
  credits: string[];
  pekan: SkyViewV2['observer'];
  scenarios: { label: string; utc: string }[];
  fixtures: { label: string; sky: SkyViewV2 }[];
}
// GeoNames 108410 via https://digital.library.unt.edu/explore/locations/p15359/
export const riyadh = { label: 'Riyadh', latitudeDegrees: 24.68773, longitudeDegrees: 46.72185 };
const rad = Math.PI / 180;
// Display only. ERA from IERS Conventions 2010 Table 1.1 with UTC standing in for UT1.
// Linear tangent-plane motion from Hipparcos J1991.25. No parallax, aberration,
// polar motion, refraction or visibility model. Never used for assessment.
export function mapSky(data: Catalogue, observer: SkyViewV2['observer'], date: Date): SkyViewV2 {
  const m = data.matrices[(date.getUTCFullYear() - 2025) * 12 + date.getUTCMonth()];
  if (!m) throw Error('Choose a UTC date from 2025 through 2030.');
  const days = date.getTime() / 86400000 - 10957.5;
  const angle =
    2 * Math.PI * ((0.779057273264 + 1.0027378119113546 * days) % 1) +
    observer.longitudeDegrees * rad;
  const c = Math.cos(angle),
    s = Math.sin(angle),
    p = observer.latitudeDegrees * rad,
    cp = Math.cos(p),
    sp = Math.sin(p);
  const k = ((days / 365.25 + 8.75) * rad) / 3600000;
  const enu: number[] = [];
  const a = data.coordinates;
  for (let i = 0; i < a.length; i += 4) {
    const ca = Math.cos(a[i]!),
      sa = Math.sin(a[i]!),
      cd = Math.cos(a[i + 1]!),
      sd = Math.sin(a[i + 1]!);
    const east = k * a[i + 2]!,
      north = k * a[i + 3]!;
    const [x, y, z] = applyTurn(m, [
      ca * (cd - north * sd) - sa * east,
      sa * (cd - north * sd) + ca * east,
      sd + north * cd,
    ]);
    const r = 1 / Math.hypot(x, y, z),
      meridian = c * x + s * y;
    enu.push((c * y - s * x) * r, (cp * z - sp * meridian) * r, (sp * z + cp * meridian) * r);
  }
  return {
    contractVersion: 'sky.v2',
    datasetId: 'portfolio-' + (observer === riyadh ? 'riyadh' : 'pekan'),
    executionScope: 'REVIEW_PREVIEW',
    utc: date.toISOString(),
    scenarioId: null,
    observer,
    stars: { ...data.stars, enu },
    culture: data.culture,
    arabicNames: data.arabicNames,
    modernNames: data.modernNames,
    provenance: {
      profileId: 'Portfolio approximation',
      displayPolicyId: 'Geometric preview',
      scientificValidationState: 'GEOMETRIC_RESULT_PENDING_VALIDATION',
      artifacts: [],
      omittedStarCount: 0,
      notices: [],
      attributions: data.credits,
    },
  };
}
