import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  coverageFromRgba,
  detectSpriteSheet,
  gridFromName,
  spriteSheetCellCoverage,
  trailingFrameCount,
} from '../assets/spriteSheetDetect.js';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { decodePngRgba } from './helpers/pngCoverage.js';

/** A coverage image of `columns × rows` cells, each holding a blob drawn by `blob(cellIndex)`. */
function sheetImage(columns, rows, cell, blob) {
  const width = columns * cell;
  const height = rows * cell;
  const coverage = new Uint8Array(width * height);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const index = r * columns + c;
      const spec = blob(index);
      if (!spec) continue;
      const { radius, value = 255, dx = 0, dy = 0 } = spec;
      const cx = c * cell + cell / 2 + dx;
      const cy = r * cell + cell / 2 + dy;
      for (let y = r * cell; y < (r + 1) * cell; y += 1) {
        for (let x = c * cell; x < (c + 1) * cell; x += 1) {
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius ** 2) coverage[y * width + x] = value;
        }
      }
    }
  }
  return { coverage, width, height };
}

describe('sprite sheet grid detection (synthetic sheets)', () => {
  it('finds a 7×7 grid with gutters rather than the 14×14 cut that slices frames', () => {
    const img = sheetImage(7, 7, 64, (i) => ({ radius: 12 + (i % 5) * 3 }));
    const { best } = detectSpriteSheet(img);
    expect(best).toMatchObject({ columns: 7, rows: 7, frameCount: 49, method: 'gutters', confidence: 'high' });
  });

  it('drops empty trailing cells from the frame count but keeps faint fading frames', () => {
    const img = sheetImage(4, 4, 32, (i) => (i < 13 ? { radius: 8, value: i === 12 ? 3 : 200 } : null));
    expect(detectSpriteSheet(img).best).toMatchObject({ columns: 4, rows: 4, frameCount: 13 });
  });

  it('finds a strip of stills (3×1)', () => {
    const img = sheetImage(3, 1, 128, (i) => ({ radius: 30 + i * 10 }));
    expect(detectSpriteSheet(img).best).toMatchObject({ columns: 3, rows: 1, frameCount: 3, confidence: 'high' });
  });

  it('finds frames that fill their cells (no gutters) by the edges between them', () => {
    const cell = 32;
    const width = 4 * cell;
    const height = 4 * cell;
    const coverage = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = Math.floor(y / cell) * 4 + Math.floor(x / cell);
        coverage[y * width + x] = 40 + ((index * 53) % 200);
      }
    }
    expect(detectSpriteSheet({ coverage, width, height }).best)
      .toMatchObject({ columns: 4, rows: 4, method: 'edges', confidence: 'medium' });
  });

  it('reports a single centred image as not a sheet', () => {
    const img = sheetImage(1, 1, 256, () => ({ radius: 90 }));
    expect(detectSpriteSheet(img).best).toBeNull();
  });

  it('ignores grids whose cells are mostly empty (one image with blank space)', () => {
    const img = sheetImage(1, 4, 32, (i) => (i === 3 ? { radius: 10 } : null));
    expect(detectSpriteSheet(img).best).toBeNull();
  });

  it('takes a grid written in the file name when the picture divides evenly', () => {
    expect(gridFromName('smoke_8x8.png', 512, 512)).toEqual({ columns: 8, rows: 8 });
    expect(gridFromName('fire 4×2', 512, 256)).toEqual({ columns: 4, rows: 2 });
    expect(gridFromName('smoke_8x8.png', 500, 512)).toBeNull();
    expect(gridFromName('tex_1024', 1024, 1024)).toBeNull();
    const img = sheetImage(4, 4, 32, () => ({ radius: 30 }));
    expect(detectSpriteSheet({ ...img, name: 'blob_4x4.png' }).best)
      .toMatchObject({ columns: 4, rows: 4, method: 'name', confidence: 'high' });
  });

  it('reads alpha, or brightness when the picture has no transparency', () => {
    const alpha = coverageFromRgba(new Uint8ClampedArray([255, 255, 255, 10, 0, 0, 0, 200]), 2, 1);
    expect([...alpha]).toEqual([10, 200]);
    const black = coverageFromRgba(new Uint8ClampedArray([30, 90, 10, 255, 0, 0, 0, 255]), 2, 1);
    expect([...black]).toEqual([90, 0]);
  });

  it('exposes per-cell coverage for the Edit Image overlay', () => {
    const img = sheetImage(2, 1, 16, (i) => (i === 0 ? { radius: 4 } : null));
    const cells = spriteSheetCellCoverage(img.coverage, img.width, img.height, { columns: 2, rows: 1 });
    expect(cells.map((c) => c.empty)).toEqual([false, true]);
    expect(trailingFrameCount(cells)).toBe(1);
  });
});

describe('sprite sheet grid detection (shipped particle textures)', () => {
  const root = path.join(assetsFixtureDir, 'Engine Content', 'Textures', 'Particles');
  const detect = (file) => {
    const { width, height, rgba } = decodePngRgba(file);
    return detectSpriteSheet({
      coverage: coverageFromRgba(rgba, width, height),
      width,
      height,
      name: path.basename(file),
    });
  };

  it('finds the RPicster sheets: Floaty 7×7 (48 frames) and Random Selection 3×1', () => {
    for (const size of [32, 64, 128]) {
      expect(detect(path.join(root, 'Flipbooks', `tex_particle_rp_floaty_${size}.png`)).best)
        .toMatchObject({ columns: 7, rows: 7, frameCount: 48, confidence: 'high' });
    }
    expect(detect(path.join(root, 'Flipbooks', 'tex_particle_rp_random_selection.png')).best)
      .toMatchObject({ columns: 3, rows: 1, frameCount: 3, confidence: 'high' });
  });

  it('never calls a single-frame particle sprite a sheet with high confidence', () => {
    const singles = readdirSync(root).filter((f) => f.endsWith('.png'));
    expect(singles.length).toBeGreaterThan(80);
    const flagged = singles.filter((f) => detect(path.join(root, f)).best?.confidence === 'high');
    expect(flagged).toEqual([]);
  });
});
