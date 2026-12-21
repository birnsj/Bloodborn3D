import { describe, expect, it } from 'vitest';
import { knockOutParticleSheetBackground } from '../particles/particleSheetTransparency.js';

function fill(width, height, rgba) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    out.set(rgba, i * 4);
  }
  return out;
}

function pixel(rgba, width, x, y) {
  const o = (y * width + x) * 4;
  return [rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3]];
}

describe('particle sheet transparency', () => {
  it('knocks out a black plate and keeps a bright centre', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [0, 0, 0, 255]);
    rgba.set([255, 120, 20, 255], ((3 * width) + 3) * 4);
    rgba.set([255, 120, 20, 255], ((3 * width) + 4) * 4);
    rgba.set([255, 120, 20, 255], ((4 * width) + 3) * 4);
    rgba.set([255, 120, 20, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([255, 120, 20, 255]);
    expect(pixel(knocked.rgba, width, 7, 7)[3]).toBe(0);
  });

  it('knocks out a white plate and keeps coloured art', () => {
    const width = 6;
    const height = 6;
    const rgba = fill(width, height, [255, 255, 255, 255]);
    rgba.set([20, 180, 40, 255], ((2 * width) + 2) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 2, 2)).toEqual([20, 180, 40, 255]);
  });

  it('keeps interior dark art that does not touch the plate', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [8, 8, 8, 255]);
    for (let y = 2; y <= 5; y += 1) {
      for (let x = 2; x <= 5; x += 1) {
        rgba.set([180, 180, 180, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([18, 18, 18, 255], ((3 * width) + 3) * 4);
    rgba.set([18, 18, 18, 255], ((3 * width) + 4) * 4);
    rgba.set([18, 18, 18, 255], ((4 * width) + 3) * 4);
    rgba.set([18, 18, 18, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)[3]).toBe(255);
    expect(pixel(knocked.rgba, width, 2, 2)[3]).toBe(255);
  });

  it('still knocks out a remaining plate when some pixels are already transparent', () => {
    const rgba = fill(4, 4, [0, 0, 0, 255]);
    rgba[3] = 0;
    const knocked = knockOutParticleSheetBackground(rgba, 4, 4);
    expect(knocked.changed).toBe(true);
    expect(knocked.rgba[3]).toBe(0);
    expect(knocked.rgba[7]).toBe(0);
  });

  it('knocks out a painted checkerboard and keeps coloured fire', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [40, 40, 40, 255]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const light = ((x >> 1) + (y >> 1)) % 2 === 0;
        rgba.set(light ? [180, 180, 180, 255] : [40, 40, 40, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([40, 180, 255, 255], ((3 * width) + 3) * 4);
    rgba.set([40, 180, 255, 255], ((3 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 1, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([40, 180, 255, 255]);
  });

  it('knocks out blue-tinted checker leftovers and keeps bright fire', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [90, 90, 90, 255]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const light = ((x >> 1) + (y >> 1)) % 2 === 0;
        rgba.set(light ? [142, 142, 142, 255] : [90, 90, 90, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([106, 148, 198, 255], ((2 * width) + 2) * 4);
    rgba.set([40, 180, 255, 255], ((3 * width) + 3) * 4);
    rgba.set([76, 218, 254, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(knocked.rgba, width, 2, 2)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([40, 180, 255, 255]);
    expect(pixel(knocked.rgba, width, 4, 4)).toEqual([76, 218, 254, 255]);
  });
});
