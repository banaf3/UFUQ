import { describe, expect, it } from 'vitest';

import { nightlyPath } from './lesson-service.js';

const DEG = Math.PI / 180;
/** East, north, up of a star from its declination and hour angle at a latitude (degrees). */
const enu = (declination: number, hourAngle: number, latitude: number) => {
  const [d, h, f] = [declination * DEG, hourAngle * DEG, latitude * DEG];
  return [
    -Math.cos(d) * Math.sin(h),
    Math.sin(d) * Math.cos(f) - Math.cos(d) * Math.cos(h) * Math.sin(f),
    Math.sin(d) * Math.sin(f) + Math.cos(d) * Math.cos(h) * Math.cos(f),
  ];
};

describe('the nightly path of a star', () => {
  it('rises due east and sets due west on the equator, up for half a turn', () => {
    const path = nightlyPath(enu(0, 30, 0), 0);
    expect(path.risingAzimuthRadians! / DEG).toBeCloseTo(90, 6);
    expect(path.settingAzimuthRadians! / DEG).toBeCloseTo(270, 6);
    expect(path.hoursUp).toBeCloseTo(23.9345 / 2, 6);
    expect(path.highestEnu[2]).toBeCloseTo(1, 4);
  });

  it('matches cos A = sin dec / cos lat for a southern star at Pekan, wherever it starts', () => {
    const latitude = 3.5467;
    const expected = Math.acos(Math.sin(-63 * DEG) / Math.cos(latitude * DEG)) / DEG;
    for (const hourAngle of [-120, 0, 150]) {
      const path = nightlyPath(enu(-63, hourAngle, latitude), latitude);
      expect(path.risingAzimuthRadians! / DEG).toBeCloseTo(expected, 4);
      expect(path.settingAzimuthRadians! / DEG).toBeCloseTo(360 - expected, 4);
      // Highest due south, at 90 - 63 - latitude degrees.
      expect(path.highestEnu[1]).toBeLessThan(0);
      expect(Math.asin(path.highestEnu[2]) / DEG).toBeCloseTo(90 - 63 - latitude, 2);
      expect(path.upNow).toBe(hourAngle === 0);
    }
  });

  it('has no rising or setting point for a star that never sets or never rises', () => {
    const always = nightlyPath(enu(80, 0, 40), 40);
    expect(always.risingAzimuthRadians).toBeNull();
    expect(always.hoursUp).toBeCloseTo(23.9345, 6);
    const never = nightlyPath(enu(-80, 0, 40), 40);
    expect(never.settingAzimuthRadians).toBeNull();
    expect(never.hoursUp).toBe(0);
  });
});
