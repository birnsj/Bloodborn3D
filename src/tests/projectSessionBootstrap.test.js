import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONTROLLER_ASSET_ID } from '../assets/playControllerAssets.js';
import { LIGHTING_RIG_TAG } from '../editor/starterLightingRig.js';
import { bootstrapProjectEditorSession } from '../editor/projectSessionBootstrap.js';

describe('projectSessionBootstrap', () => {
  it('applies default controller + starter lighting without New Level spawn', () => {
    const applyLevelData = vi.fn();
    const selectAsset = vi.fn();
    bootstrapProjectEditorSession({
      applyLevelData,
      selectAsset,
      statusMessage: 'ok',
    });

    expect(selectAsset).toHaveBeenCalledWith(DEFAULT_CONTROLLER_ASSET_ID);
    expect(applyLevelData).toHaveBeenCalledTimes(1);
    const [data, opts] = applyLevelData.mock.calls[0];
    expect(opts.fileName).toBe('untitled.json');
    expect(opts.statusMessage).toBe('ok');
    expect(data.play?.controller).toBe('firstPerson');
    expect(data.play?.controllerAssetId).toBe(DEFAULT_CONTROLLER_ASSET_ID);
    expect(data.actors?.some((a) => a.name === 'Player Start')).toBe(false);
    expect(data.actors?.some((a) => (a.tags || []).includes(LIGHTING_RIG_TAG)
      || a.name === 'Lighting Rig')).toBe(true);
  });
});
