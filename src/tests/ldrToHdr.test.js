import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectImageMagic } from '../../vite-plugins/fsSafety.js';
import {
  encodeRadianceHdrFromRgba8,
  inverseTonemapLinear,
  linearRgbToRgbe,
  srgb8ToLinear,
} from '../skybox/ldrToHdr.js';

const ROOT = process.cwd();
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

describe('ldrToHdr math', () => {
  it('maps sRGB black/white and expands highlights', () => {
    expect(srgb8ToLinear(0)).toBeCloseTo(0, 5);
    expect(srgb8ToLinear(255)).toBeCloseTo(1, 5);
    expect(inverseTonemapLinear(0)).toBe(0);
    expect(inverseTonemapLinear(0.5, 4)).toBeGreaterThan(0.5);
    expect(inverseTonemapLinear(0.9, 4)).toBeGreaterThan(inverseTonemapLinear(0.5, 4));
  });

  it('packs bright linear RGB into RGBE', () => {
    const [r, g, b, e] = linearRgbToRgbe(1, 2, 0.5);
    expect(e).toBeGreaterThan(128);
    expect(Math.max(r, g, b)).toBeGreaterThan(0);
    expect(linearRgbToRgbe(0, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('writes a Radiance HDR that passes magic detection', () => {
    const width = 16;
    const height = 8;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 200;
      rgba[i + 1] = 160;
      rgba[i + 2] = 80;
      rgba[i + 3] = 255;
    }
    const hdr = encodeRadianceHdrFromRgba8(rgba, width, height, { strength: 4 });
    const text = Buffer.from(hdr.subarray(0, 64)).toString('utf8');
    expect(text.startsWith('#?RADIANCE')).toBe(true);
    expect(text).toContain(`-Y ${height} +X ${width}`);
    expect(detectImageMagic(Buffer.from(hdr))).toBe('hdr');
  });
});

describe('Convert to HDR wiring', () => {
  it('mounts Convert to HDR in the Skybox sidebar', () => {
    const workspace = read('src/editor/skybox/SkyboxWorkspace.jsx');
    expect(workspace).toContain("import { ConvertSkyHdrSection } from './ConvertSkyHdrSection.jsx'");
    expect(workspace).toContain('<ConvertSkyHdrSection onConverted={(asset) => patchDraft({ imageAssetId: asset.id })} />');
  });

  it('converts PNG/JPG through importTexture into Environments as .hdr', () => {
    const section = read('src/editor/skybox/ConvertSkyHdrSection.jsx');
    expect(section).toContain("const SKY_IMAGE_FOLDER = 'Environments'");
    expect(section).toContain('convertLdrImageUrlToHdr');
    expect(section).toContain('importTexture(file');
    expect(section).toContain('.hdr');
    expect(section).toContain('Highlight strength');
  });
});
