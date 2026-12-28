import { describe, expect, it } from 'vitest';
import {
  applyAssetDisplayRename,
  assetKindSupportsDisplayRename,
  DEFINITION_NAME_KINDS,
  normalizeAssetDisplayName,
} from '../assets/renameAsset.js';

describe('renameAsset', () => {
  it('normalizes display names and refuses empty or path-like values', () => {
    expect(normalizeAssetDisplayName('  Dawn  ')).toEqual({ ok: true, name: 'Dawn' });
    expect(normalizeAssetDisplayName('').ok).toBe(false);
    expect(normalizeAssetDisplayName('a/b').ok).toBe(false);
    expect(normalizeAssetDisplayName('a\\b').ok).toBe(false);
  });

  it('supports mesh/texture/material/skybox and not levels', () => {
    expect(assetKindSupportsDisplayRename('mesh')).toBe(true);
    expect(assetKindSupportsDisplayRename('texture')).toBe(true);
    expect(assetKindSupportsDisplayRename('skybox')).toBe(true);
    expect(assetKindSupportsDisplayRename('level')).toBe(false);
    expect(DEFINITION_NAME_KINDS.has('skybox')).toBe(true);
    expect(DEFINITION_NAME_KINDS.has('canvas')).toBe(true);
    expect(DEFINITION_NAME_KINDS.has('timeline')).toBe(true);
    expect(DEFINITION_NAME_KINDS.has('texture')).toBe(false);
  });

  it('renames the registry entry without changing id or path', () => {
    const entry = {
      id: 'tex_1',
      kind: 'texture',
      name: 'Old',
      path: 'Textures/old.png',
      updatedAt: 1,
    };
    const result = applyAssetDisplayRename(entry, 'New Sky');
    expect(result.error).toBeUndefined();
    expect(result.entry.id).toBe('tex_1');
    expect(result.entry.path).toBe('Textures/old.png');
    expect(result.entry.name).toBe('New Sky');
    expect(result.syncDefinition).toBe(false);
    expect(result.unchanged).toBe(false);
  });

  it('marks definition-backed kinds for JSON name sync', () => {
    const result = applyAssetDisplayRename(
      { id: 'sky_1', kind: 'skybox', name: 'Studio', path: 'skyboxes/sky_1.json' },
      'Studio HDR',
    );
    expect(result.syncDefinition).toBe(true);
    expect(result.entry.name).toBe('Studio HDR');
  });

  it('refuses levels and empty names', () => {
    expect(applyAssetDisplayRename(
      { id: 'lvl', kind: 'level', name: 'Demo' },
      'Other',
    ).error).toMatch(/Rename Level/i);
    expect(applyAssetDisplayRename(
      { id: 'tex_1', kind: 'texture', name: 'A' },
      '   ',
    ).error).toMatch(/Enter a name/i);
  });
});
