import { describe, expect, it } from 'vitest';
import {
  characterIdForMeshAsset,
  isSkeletalMeshAsset,
  listSkeletalCharacterChoices,
  listSkeletalMeshChoices,
} from '../editor/characters/skeletalMeshAssets.js';

describe('skeletalMeshAssets', () => {
  it('detects skinned / rigged mesh entries', () => {
    expect(isSkeletalMeshAsset({
      kind: 'mesh',
      id: 'm1',
      meta: { hasSkinned: true },
    })).toBe(true);
    expect(isSkeletalMeshAsset({
      kind: 'mesh',
      id: 'm2',
      tags: ['meshy', 'rigged'],
    })).toBe(true);
    expect(isSkeletalMeshAsset({
      kind: 'mesh',
      id: 'm3',
      meta: { meshyResource: 'rigging' },
    })).toBe(true);
    expect(isSkeletalMeshAsset({
      kind: 'mesh',
      id: 'm4',
      meta: { provenance: { kind: 'meshy-rigging' } },
    })).toBe(true);
    expect(isSkeletalMeshAsset({
      kind: 'mesh',
      id: 'prop',
      tags: ['meshy'],
      meta: { meshyResource: 'image-to-3d' },
    })).toBe(false);
    expect(isSkeletalMeshAsset({ kind: 'texture', id: 't1' })).toBe(false);
  });

  it('lists skeletal choices and keeps a non-skeletal current assignment', () => {
    const meshes = [
      { id: 'prop', kind: 'mesh', name: 'Cube', tags: [] },
      { id: 'hero', kind: 'mesh', name: 'Hero', tags: ['rigged'] },
    ];
    expect(listSkeletalMeshChoices(meshes).map((m) => m.id)).toEqual(['hero']);
    expect(listSkeletalMeshChoices(meshes, 'prop').map((m) => m.id)).toEqual(['prop', 'hero']);
    expect(listSkeletalMeshChoices(meshes, 'hero').map((m) => m.id)).toEqual(['hero']);
  });

  it('lists skeletal characters and keeps a non-skeletal current character', () => {
    const meshes = [
      { id: 'prop', kind: 'mesh', name: 'Cube', tags: [] },
      { id: 'hero', kind: 'mesh', name: 'Hero', tags: ['rigged'] },
    ];
    const characters = [
      { id: 'c_prop', name: 'Prop Guy', meshAssetId: 'prop' },
      { id: 'c_hero', name: 'Hero', meshAssetId: 'hero' },
    ];
    expect(listSkeletalCharacterChoices(characters, meshes).map((c) => c.id)).toEqual(['c_hero']);
    expect(listSkeletalCharacterChoices(characters, meshes, 'c_prop').map((c) => c.id))
      .toEqual(['c_prop', 'c_hero']);
  });

  it('picks the character that uses a skeletal mesh, then a name match', () => {
    const characters = [
      { id: 'c_other', name: 'Other', meshAssetId: 'mesh_hero' },
      { id: 'c_hero', name: 'Hero', meshAssetId: 'mesh_hero' },
      { id: 'c_named', name: 'aluna01', meshAssetId: 'mesh_other' },
    ];
    expect(characterIdForMeshAsset(characters, 'mesh_hero', 'Hero')).toBe('c_hero');
    expect(characterIdForMeshAsset(characters, 'mesh_hero', 'Missing')).toBe('c_other');
    expect(characterIdForMeshAsset(characters, 'mesh_none', 'aluna01')).toBe('c_named');
    expect(characterIdForMeshAsset(characters, 'mesh_none', 'Nobody')).toBe(null);
  });
});
