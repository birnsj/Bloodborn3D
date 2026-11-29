import { describe, expect, it } from 'vitest';
import { ASSET_DRAG_MIME_LENSFLARE } from '../assets/assetCatalog.js';
import {
  lensflareBakePartial,
  lightActorIdsForLensflareDrop,
} from '../editor/lensflare/applyLensflareAsset.js';
import { createLensflareDefinition } from '../lensflare/LensflareDefinition.js';

describe('lensflare viewport drop', () => {
  it('exports a dragover kind mime for lensflare assets', () => {
    expect(ASSET_DRAG_MIME_LENSFLARE).toBe('application/x-bloodbound-asset-lensflare');
  });

  it('bakes enabled elements + asset id onto a light partial', () => {
    const def = createLensflareDefinition({
      id: 'flare_soft',
      name: 'Soft Flare',
      preset: 'soft',
    });
    const partial = lensflareBakePartial(def);
    expect(partial.lensflareEnabled).toBe(true);
    expect(partial.lensflareAssetId).toBe('flare_soft');
    expect(partial.lensflareElements.length).toBeGreaterThan(0);
  });

  it('prefers a light under the cursor, else selected lights', () => {
    const world = {
      getActor(id) {
        if (id === 'L1' || id === 'L2') return { getComponent: (t) => (t === 'Light' ? {} : null) };
        if (id === 'M1') return { getComponent: () => null };
        return null;
      },
    };
    expect(lightActorIdsForLensflareDrop(world, 'L1', ['L2', 'M1'])).toEqual(['L1']);
    // Non-light hit falls through to selected lights.
    expect(lightActorIdsForLensflareDrop(world, 'M1', ['L2', 'M1'])).toEqual(['L2']);
    expect(lightActorIdsForLensflareDrop(world, null, ['M1', 'L2', 'L1'])).toEqual(['L2', 'L1']);
    expect(lightActorIdsForLensflareDrop(world, null, ['M1'])).toEqual([]);
    expect(lightActorIdsForLensflareDrop(null, 'L1', ['L1'])).toEqual([]);
  });
});

