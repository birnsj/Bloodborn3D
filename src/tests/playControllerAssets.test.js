import { describe, expect, it } from 'vitest';
import {
  ASSET_KINDS,
  createEmptyRegistry,
  listByKind,
  normalizeRegistry,
} from '../assets/AssetRegistry.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import {
  controllerIdFromAsset,
  ensurePlayControllerAssets,
  isPlayControllerAsset,
  listBuiltinPlayControllerEntries,
  playControllerAssetId,
  PLAY_CONTROLLER_FOLDER,
} from '../assets/playControllerAssets.js';
import { toCatalogAsset } from '../assets/assetCatalog.js';
import { PLAY_CONTROLLER_IDS } from '../core/worldPlay.js';
import { isBuiltinContentFolder } from '../assets/contentFolders.js';

describe('playControllerAssets', () => {
  it('lists the three built-in controller entries', () => {
    const entries = listBuiltinPlayControllerEntries();
    expect(entries).toHaveLength(3);
    expect(entries.map((e) => e.meta.controllerId)).toEqual([...PLAY_CONTROLLER_IDS]);
    expect(entries.every((e) => e.kind === ASSET_KINDS.controller)).toBe(true);
    expect(PLAY_CONTROLLER_FOLDER).toBe('Engine Content/Controllers');
    expect(entries.every((e) => e.folder === PLAY_CONTROLLER_FOLDER)).toBe(true);
    expect(entries.every((e) => e.path.startsWith(`${PLAY_CONTROLLER_FOLDER}/`))).toBe(true);
  });

  it('seeds Controllers into every normalized registry', () => {
    const reg = normalizeRegistry(createEmptyRegistry());
    const controllers = listByKind(reg, ASSET_KINDS.controller);
    expect(controllers).toHaveLength(3);
    expect(controllers.map((c) => c.id).sort()).toEqual([
      'controller_firstPerson',
      'controller_isometric',
      'controller_thirdPerson',
    ].sort());
    expect(ASSET_FOLDERS).toContain('Engine Content/Controllers');
    expect(isBuiltinContentFolder('Engine Content/Controllers')).toBe(true);
  });

  it('keeps built-ins when re-ensuring over a populated registry', () => {
    const base = normalizeRegistry({
      assets: [{
        id: 'mesh_x',
        kind: 'mesh',
        name: 'X',
        folder: 'Meshes',
        path: 'meshes/x.glb',
      }],
    });
    const again = ensurePlayControllerAssets(base);
    expect(listByKind(again, ASSET_KINDS.mesh)).toHaveLength(1);
    expect(listByKind(again, ASSET_KINDS.controller)).toHaveLength(3);
  });

  it('resolves controller ids and catalog previews', () => {
    const entry = listBuiltinPlayControllerEntries()[0];
    expect(playControllerAssetId('firstPerson')).toBe('controller_firstPerson');
    expect(controllerIdFromAsset(entry)).toBe('firstPerson');
    expect(isPlayControllerAsset(entry)).toBe(true);
    const catalog = toCatalogAsset(entry);
    expect(catalog.type).toBe('controller');
    expect(catalog.preview.kind).toBe('icon');
    expect(catalog.preview.icon).toBe('controller');
  });

  it('built-in definitions include play and pawn', async () => {
    const { playControllerDefinition } = await import('../assets/playControllerAssets.js');
    const def = playControllerDefinition('firstPerson');
    expect(def.play.controller).toBe('firstPerson');
    expect(def.pawn.nodes.some((n) => n.kind === 'collision')).toBe(true);
  });
});
