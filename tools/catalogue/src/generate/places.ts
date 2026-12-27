/** The cities of the teaching sky, from their curation record (IMP-029). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type TeachingPlacesPayload, validateTeachingPlaces } from '@ufuq/catalogue-schema';

import { type ArtifactEnvelope, canonicalJson, envelope, sha256Hex } from '../canonical-json.js';
import { loadApproval } from './profile-v1-data.js';

export function generateTeachingPlaces(root: string): ArtifactEnvelope<TeachingPlacesPayload> {
  const { places } = JSON.parse(
    readFileSync(join(root, 'data/curation/places/places.v1.json'), 'utf8'),
  ) as TeachingPlacesPayload;
  const payload: TeachingPlacesPayload = { places };
  const errors = validateTeachingPlaces(payload);
  if (errors.length > 0) throw new Error(`Teaching places are invalid:\n${errors.join('\n')}`);
  const { approval } = loadApproval(root, 'teaching-places-v1', sha256Hex(canonicalJson(payload)));
  return envelope('UFUQ_TEACHING_PLACES', 'teaching-places-v1', '1', payload, approval);
}
