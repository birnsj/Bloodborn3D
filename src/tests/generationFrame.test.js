import { describe, expect, it } from 'vitest';
import {
  describeTilingDirection,
  resolveGenerationPixelSize,
} from '../editor/aiAssets/generationFrame.js';

describe('generation frame pixel size', () => {
  it('resolves known Nano Banana / OpenArt table sizes', () => {
    expect(resolveGenerationPixelSize({
      aspectRatio: '1:1',
      resolution: '2K',
    })).toMatchObject({ width: 2048, height: 2048, source: 'table' });

    expect(resolveGenerationPixelSize({
      aspectRatio: '16:9',
      resolution: '1K',
    })).toMatchObject({ width: 1376, height: 768, source: 'table' });

    expect(resolveGenerationPixelSize({
      aspectRatio: '9:16',
      resolution: '4K',
    })).toMatchObject({ width: 3072, height: 5504, source: 'table' });
  });

  it('treats lowercase k tiers as the same image size and scales 8K / 768sq', () => {
    expect(resolveGenerationPixelSize({
      aspectRatio: '1:1',
      resolution: '2k',
    })).toMatchObject({ width: 2048, height: 2048, source: 'table' });

    expect(resolveGenerationPixelSize({
      aspectRatio: '16:9',
      resolution: '4k',
    })).toMatchObject({ width: 5504, height: 3072, source: 'table' });

    expect(resolveGenerationPixelSize({
      aspectRatio: '1:1',
      resolution: '8K',
    })).toMatchObject({ width: 8192, height: 8192, source: 'fallback' });

    expect(resolveGenerationPixelSize({
      aspectRatio: '16:9',
      resolution: '768sq',
    })).toMatchObject({ width: 768, height: 768, source: 'table' });
  });

  it('sizes video resolutions by their short side (720p is 1280×720 at 16:9)', () => {
    expect(resolveGenerationPixelSize({ aspectRatio: '16:9', resolution: '720p' }))
      .toMatchObject({ width: 1280, height: 720, source: 'video' });
    expect(resolveGenerationPixelSize({ aspectRatio: '9:16', resolution: '720p' }))
      .toMatchObject({ width: 720, height: 1280, source: 'video' });
    expect(resolveGenerationPixelSize({ aspectRatio: '16:9', resolution: '1080p' }))
      .toMatchObject({ width: 1920, height: 1080, source: 'video' });
    expect(resolveGenerationPixelSize({ aspectRatio: '1:1', resolution: '720p' }))
      .toMatchObject({ width: 720, height: 720, source: 'video' });
  });

  it('prefers explicit width/height when provided', () => {
    expect(resolveGenerationPixelSize({
      aspectRatio: '1:1',
      resolution: '1K',
      width: 640,
      height: 480,
    })).toMatchObject({ width: 640, height: 480, source: 'explicit' });
  });

  it('describes tiling direction from checkboxes', () => {
    expect(describeTilingDirection({})).toBe('No tiling');
    expect(describeTilingDirection({ tileHorizontal: true })).toBe('Tiles horizontally');
    expect(describeTilingDirection({ tileVertical: true })).toBe('Tiles vertically');
    expect(describeTilingDirection({ tileHorizontal: true, tileVertical: true }))
      .toBe('Tiles horizontally and vertically');
  });
});
