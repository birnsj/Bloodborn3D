/**
 * HDR/EXR environment maps decode to a tone-mapped thumbnail instead of a broken <img>.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FloatType } from 'three';
import { encodeRadianceHdrFromRgba8 } from '../skybox/ldrToHdr.js';
import {
  isHdrThumbnailUrl,
  parseEnvironmentMapBuffer,
  toneMapHdrToRgba,
} from '../editor/assets/hdrThumbnail.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

function rgbaFill(width, height, paint) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const i = (y * width + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

describe('HDR thumbnail decode', () => {
  it('treats .hdr and .exr URLs as environment maps, including query strings', () => {
    expect(isHdrThumbnailUrl('/assets/Engine Content/Environments/tex_batch1_studio.hdr')).toBe(true);
    expect(isHdrThumbnailUrl('/assets/foo.EXR?v=2')).toBe(true);
    expect(isHdrThumbnailUrl('/assets/previews/stone.png')).toBe(false);
    expect(isHdrThumbnailUrl('')).toBe(false);
  });

  it('keeps a brighter linear pixel brighter after auto exposure', () => {
    const parsed = {
      width: 2,
      height: 1,
      type: FloatType,
      flipY: true,
      data: new Float32Array([
        0.05, 0.05, 0.05, 1,
        4, 4, 4, 1,
      ]),
    };
    const thumb = toneMapHdrToRgba(parsed, 2);
    expect(thumb.width).toBe(2);
    expect(thumb.data[0]).toBeLessThan(thumb.data[4]);
    expect(thumb.data[7]).toBe(255);
  });

  it('keeps the encoded HDR top row at the top of the thumbnail', () => {
    const width = 8;
    const height = 8;
    const rgba = rgbaFill(width, height, (_x, y) => (y < 4 ? [220, 20, 20] : [20, 20, 220]));
    const encoded = encodeRadianceHdrFromRgba8(rgba, width, height);
    const parsed = parseEnvironmentMapBuffer(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength), 'sample.hdr');
    expect(parsed.flipY).toBe(true);
    const thumb = toneMapHdrToRgba(parsed, 8);
    const top = thumb.data[0];
    const topBlue = thumb.data[2];
    const bottom = (thumb.height - 1) * thumb.width * 4;
    expect(top).toBeGreaterThan(topBlue);
    expect(thumb.data[bottom + 2]).toBeGreaterThan(thumb.data[bottom]);
  });

  it('decodes a shipped studio HDR into a readable thumbnail', () => {
    const file = join(ROOT, 'public/assets/Engine Content/Environments/tex_batch1_studio.hdr');
    const bytes = readFileSync(file);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const parsed = parseEnvironmentMapBuffer(buffer, file);
    expect(parsed.width).toBeGreaterThan(8);
    const thumb = toneMapHdrToRgba(parsed);
    expect(thumb.width).toBeLessThanOrEqual(128);
    expect(thumb.height).toBeLessThanOrEqual(128);
    let lit = 0;
    for (let i = 0; i < thumb.data.length; i += 4) {
      if (thumb.data[i] + thumb.data[i + 1] + thumb.data[i + 2] > 24) lit += 1;
    }
    expect(lit).toBeGreaterThan(thumb.width * thumb.height * 0.2);
  });
});
