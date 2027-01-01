import { describe, expect, it } from 'vitest';
import { toMeters } from '../core/units.js';
import {
  WEAPON_CLIP_ANIM_ROOT,
  clipCopyAssetIds,
  createWeaponRestClipTracks,
  deleteNodeKeysAtTime,
  nodeHasKeyAtTime,
  recordNodePoseKeys,
  upsertClipKeyframe,
} from '../animation/weaponClipKeys.js';

const pistol = {
  id: 'prefab_weapon_pistol_blockout',
  actors: [
    {
      id: 'tpl_blockout_slide',
      transform: {
        position: { x: 0, y: 3.2, z: -7 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    },
  ],
};

describe('weapon clip keys', () => {
  it('seeds rest tracks in meters using Play node names', () => {
    const tracks = createWeaponRestClipTracks(pistol);
    const slide = tracks.find((t) => t.path === 'tpl_blockout_slide.position');
    expect(tracks.some((t) => t.path === `${WEAPON_CLIP_ANIM_ROOT}.position`)).toBe(true);
    expect(slide.times).toEqual([0]);
    expect(slide.values[0]).toBeCloseTo(0);
    expect(slide.values[1]).toBeCloseTo(toMeters(3.2));
    expect(slide.values[2]).toBeCloseTo(toMeters(-7));
  });

  it('records and replaces a part pose at the playhead', () => {
    const rest = createWeaponRestClipTracks(pistol);
    const first = recordNodePoseKeys(rest, 1, 'tpl_blockout_slide', 0.2, {
      px: 0, py: 0.032, pz: -0.06, qx: 0, qy: 0, qz: 0, qw: 1, sx: 1, sy: 1, sz: 1,
    });
    expect(nodeHasKeyAtTime(first.tracks, 'tpl_blockout_slide', 0.2)).toBe(true);
    const replaced = recordNodePoseKeys(first.tracks, first.duration, 'tpl_blockout_slide', 0.2, {
      px: 0, py: 0.032, pz: -0.05, qx: 0, qy: 0, qz: 0, qw: 1, sx: 1, sy: 1, sz: 1,
    });
    const pos = replaced.tracks.find((t) => t.path === 'tpl_blockout_slide.position');
    expect(pos.times.filter((t) => Math.abs(t - 0.2) < 1e-3)).toHaveLength(1);
    const idx = pos.times.findIndex((t) => Math.abs(t - 0.2) < 1e-3);
    expect(pos.values[idx * 3 + 2]).toBeCloseTo(-0.05);
  });

  it('deletes keys at the playhead and keeps remaining tracks', () => {
    const rest = createWeaponRestClipTracks(pistol);
    const keyed = recordNodePoseKeys(rest, 1, 'tpl_blockout_slide', 0.4, {
      px: 0, py: 0.032, pz: -0.06, qx: 0, qy: 0, qz: 0, qw: 1, sx: 1, sy: 1, sz: 1,
    });
    const deleted = deleteNodeKeysAtTime(keyed.tracks, keyed.duration, 'tpl_blockout_slide', 0.4);
    expect(nodeHasKeyAtTime(deleted.tracks, 'tpl_blockout_slide', 0.4)).toBe(false);
    expect(nodeHasKeyAtTime(deleted.tracks, 'tpl_blockout_slide', 0)).toBe(true);
    expect(deleted.tracks.length).toBeGreaterThan(0);
  });

  it('extends duration when a key sits past the end', () => {
    const next = upsertClipKeyframe([], 0.1, {
      path: 'tpl_blockout_slide.position',
      valueType: 'vector3',
      time: 0.8,
      values: [0, 0, 0],
    });
    expect(next.duration).toBeCloseTo(0.8);
  });

  it('keeps Duplicate / Save As ids from the source clip', () => {
    expect(clipCopyAssetIds({ characterId: null, meshAssetId: null })).toEqual({
      characterId: null,
      meshAssetId: null,
    });
    expect(clipCopyAssetIds({ characterId: 'char_a', meshAssetId: 'mesh_a' })).toEqual({
      characterId: 'char_a',
      meshAssetId: 'mesh_a',
    });
  });
});
