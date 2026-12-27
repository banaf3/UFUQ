/** Cities of the teaching sky (IMP-029): sourced points with a time zone for display. */
export interface TeachingPlaceRecord {
  readonly placeId: string;
  readonly name: string;
  readonly country: string;
  readonly latitudeDegrees: number;
  readonly longitudeDegrees: number;
  /** IANA time zone, used only to show local time. */
  readonly timeZone: string;
  readonly source: { readonly sourceId: string; readonly locator: string };
}

export interface TeachingPlacesPayload {
  readonly places: readonly TeachingPlaceRecord[];
}

/** South of this al-Jady stays on or under the horizon, so no lesson can be followed. */
export const MINIMUM_TEACHING_LATITUDE_DEGREES = 3;

/** Returns the violations; an empty list means the places are structurally valid. */
export function validateTeachingPlaces(payload: TeachingPlacesPayload): string[] {
  const errors: string[] = [];
  if (!Array.isArray(payload.places) || payload.places.length === 0) return ['No places.'];
  const seen = new Set<string>();
  for (const place of payload.places) {
    if (!/^[a-z][a-z-]{1,39}$/.test(place.placeId))
      errors.push(`Place identifier ${place.placeId} is malformed.`);
    if (seen.has(place.placeId)) errors.push(`Duplicate place ${place.placeId}.`);
    seen.add(place.placeId);
    if (!place.name?.trim() || !place.country?.trim())
      errors.push(`${place.placeId} needs a name and a country.`);
    if (
      !Number.isFinite(place.latitudeDegrees) ||
      place.latitudeDegrees < MINIMUM_TEACHING_LATITUDE_DEGREES ||
      place.latitudeDegrees > 60
    )
      errors.push(`${place.placeId} latitude is outside the teaching range.`);
    if (!Number.isFinite(place.longitudeDegrees) || Math.abs(place.longitudeDegrees) > 180)
      errors.push(`${place.placeId} longitude is out of range.`);
    if (!/^[A-Za-z]+\/[A-Za-z_/]+$/.test(place.timeZone))
      errors.push(`${place.placeId} time zone is malformed.`);
    if (!place.source?.sourceId || !place.source?.locator)
      errors.push(`${place.placeId} coordinates are uncited.`);
  }
  return errors;
}
