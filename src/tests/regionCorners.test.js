import { describe, expect, it } from 'vitest';
import {
  boundsFromCorners,
  rectangleCorners,
  regionCorners,
  regionIsSkewed,
  regionWithMovedCorner,
  warpOutputSize,
} from '../editor/projectArt/regionCorners.js';
import {
  applyHomography,
  homographyFromQuads,
  warpQuadPixels,
} from '../editor/projectArt/regionPerspectiveCrop.js';
import {
  __testResetAiAssetsUi,
  getAiAssetsUiState,
  setSelectedRegion,
} from '../editor/aiAssets/aiAssetsUiStore.js';

const rect = {
  itemId: 'art_1',
  relativePath: 'Environments/a.png',
  title: 'Alpha',
  x: 0.2,
  y: 0.2,
  width: 0.4,
  height: 0.4,
  naturalWidth: 100,
  naturalHeight: 80,
};

describe('regionCorners', () => {
  it('builds rectangle corners and keeps a stored quad', () => {
    const corners = rectangleCorners(rect);
    expect(corners[0].x).toBeCloseTo(0.2);
    expect(corners[0].y).toBeCloseTo(0.2);
    expect(corners[1].x).toBeCloseTo(0.6);
    expect(corners[1].y).toBeCloseTo(0.2);
    expect(corners[2].x).toBeCloseTo(0.6);
    expect(corners[2].y).toBeCloseTo(0.6);
    expect(corners[3].x).toBeCloseTo(0.2);
    expect(corners[3].y).toBeCloseTo(0.6);
    const skewed = {
      ...rect,
      corners: [
        { x: 0.22, y: 0.18 },
        { x: 0.7, y: 0.24 },
        { x: 0.62, y: 0.66 },
        { x: 0.18, y: 0.58 },
      ],
    };
    expect(regionCorners(skewed)[1]).toEqual({ x: 0.7, y: 0.24 });
    expect(regionIsSkewed(rect)).toBe(false);
    expect(regionIsSkewed(skewed)).toBe(true);
    expect(boundsFromCorners(skewed.corners).x).toBeCloseTo(0.18);
  });

  it('moves one corner and recomputes the axis-aligned bounds', () => {
    const next = regionWithMovedCorner(rect, 1, { x: 0.75, y: 0.15 });
    expect(next.corners[1]).toEqual({ x: 0.75, y: 0.15 });
    expect(next.x).toBeCloseTo(0.2);
    expect(next.y).toBeCloseTo(0.15);
    expect(next.width).toBeCloseTo(0.55);
    expect(next.height).toBeCloseTo(0.45);
  });

  it('stores skewed corners on the selected region', () => {
    __testResetAiAssetsUi();
    setSelectedRegion({
      ...rect,
      corners: [
        { x: 0.22, y: 0.18 },
        { x: 0.7, y: 0.24 },
        { x: 0.62, y: 0.66 },
        { x: 0.18, y: 0.58 },
      ],
    });
    const stored = getAiAssetsUiState().selectedRegion;
    expect(stored.corners).toHaveLength(4);
    expect(stored.x).toBeCloseTo(0.18);
    expect(stored.width).toBeCloseTo(0.52);
    __testResetAiAssetsUi();
  });
});

describe('regionPerspectiveCrop', () => {
  it('maps destination corners onto the source quad', () => {
    const dest = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 8 },
      { x: 0, y: 8 },
    ];
    const src = [
      { x: 2, y: 1 },
      { x: 12, y: 2 },
      { x: 11, y: 9 },
      { x: 1, y: 8 },
    ];
    const h = homographyFromQuads(dest, src);
    expect(h).toBeTruthy();
    dest.forEach((corner, i) => {
      const mapped = applyHomography(h, corner.x, corner.y);
      expect(mapped.x).toBeCloseTo(src[i].x, 5);
      expect(mapped.y).toBeCloseTo(src[i].y, 5);
    });
  });

  it('warps a solid source quad into a rectangle of the requested size', () => {
    const width = 8;
    const height = 8;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 200;
      data[i + 1] = 40;
      data[i + 2] = 10;
      data[i + 3] = 255;
    }
    const srcQuad = [
      { x: 1, y: 1 },
      { x: 6, y: 2 },
      { x: 6, y: 6 },
      { x: 1, y: 6 },
    ];
    const size = warpOutputSize(srcQuad);
    const out = warpQuadPixels({
      data,
      width,
      height,
      srcQuad,
      destW: 4,
      destH: 4,
    });
    expect(size.width).toBeGreaterThan(1);
    expect(out).toHaveLength(4 * 4 * 4);
    expect(out[0]).toBeGreaterThan(150);
    expect(out[3]).toBeGreaterThan(200);
  });
});
