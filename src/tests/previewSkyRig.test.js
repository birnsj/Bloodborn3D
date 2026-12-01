import { describe, expect, it } from 'vitest';
import {
  lightSliderToSunAzimuth,
  sunDirectionFromElevationAzimuth,
} from '../runtime/previewSkyRig.js';

describe('previewSkyRig', () => {
  it('maps the Light slider ends onto a full sun orbit', () => {
    expect(lightSliderToSunAzimuth(0.2)).toBeCloseTo(0, 5);
    expect(lightSliderToSunAzimuth(2)).toBeCloseTo(360, 5);
    expect(lightSliderToSunAzimuth(1.1)).toBeGreaterThan(100);
    expect(lightSliderToSunAzimuth(1.1)).toBeLessThan(200);
  });

  it('builds a unit sun direction from elevation and azimuth', () => {
    const dir = sunDirectionFromElevationAzimuth(90, 0);
    expect(dir.length()).toBeCloseTo(1, 5);
    expect(dir.y).toBeCloseTo(1, 5);
  });
});
