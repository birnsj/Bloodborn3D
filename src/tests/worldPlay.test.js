import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORLD_PLAY,
  mergeWorldPlay,
  normalizeWorldPlay,
  PLAY_CONTROLLER_IDS,
} from '../core/worldPlay.js';
import { World } from '../core/World.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { resolvePlaySettings } from '../runtime/play/createPlayController.js';

describe('world.play', () => {
  it('defaults to first-person Minimal camera settings', () => {
    expect(normalizeWorldPlay(null)).toEqual(DEFAULT_WORLD_PLAY);
    expect(DEFAULT_WORLD_PLAY.controller).toBe('firstPerson');
  });

  it('clamps controller ids and nested ranges', () => {
    const next = normalizeWorldPlay({
      controller: 'nope',
      moveSpeed: 99999,
      lookSensitivity: 0.01,
      firstPerson: { eyeHeight: 5, fov: 200 },
      thirdPerson: { boomLag: 250, pitchMin: 40, pitchMax: 10 },
    });
    expect(next.controller).toBe('firstPerson');
    expect(next.moveSpeed).toBe(2000);
    expect(next.lookSensitivity).toBe(0.25);
    expect(next.firstPerson.eyeHeight).toBe(40);
    expect(next.firstPerson.fov).toBe(120);
    expect(next.firstPerson.motion.gunLag.enabled).toBe(false);
    expect(next.thirdPerson.boomLag).toBe(100);
    expect(next.thirdPerson.pitchMin).toBeLessThanOrEqual(next.thirdPerson.pitchMax);
  });

  it('merges nested mode patches', () => {
    const merged = mergeWorldPlay(DEFAULT_WORLD_PLAY, {
      controller: 'thirdPerson',
      thirdPerson: { boomLength: 500 },
    });
    expect(merged.controller).toBe('thirdPerson');
    expect(merged.thirdPerson.boomLength).toBe(500);
    expect(merged.thirdPerson.boomHeight).toBe(DEFAULT_WORLD_PLAY.thirdPerson.boomHeight);
  });

  it('round-trips through level serialize/load', () => {
    const world = new World({
      name: 'PlayCam',
      play: { controller: 'isometric', isometric: { distance: 1500 } },
    });
    const json = serializeLevel(world);
    expect(json.play.controller).toBe('isometric');
    const restored = deserializeLevel(json);
    expect(restored.play.controller).toBe('isometric');
    expect(restored.play.isometric.distance).toBe(1500);
  });

  it('keeps a song id and omits a blank or malformed one', () => {
    expect(normalizeWorldPlay({ songAssetId: 'aud_39aa2003301e' }).songAssetId).toBe('aud_39aa2003301e');
    expect(normalizeWorldPlay({ songAssetId: '' }).songAssetId).toBeUndefined();
    expect(normalizeWorldPlay({ songAssetId: 'not-a-song' }).songAssetId).toBeUndefined();
    const merged = mergeWorldPlay(
      { songAssetId: 'aud_39aa2003301e' },
      { moveSpeed: 400 },
    );
    expect(merged.songAssetId).toBe('aud_39aa2003301e');
    expect(merged.songLoop).toBe(true);
    expect(mergeWorldPlay(merged, { songAssetId: '' }).songAssetId).toBeUndefined();
    expect(mergeWorldPlay(merged, { songLoop: false }).songLoop).toBe(false);
    expect(normalizeWorldPlay({ songLoop: false }).songLoop).toBeUndefined();
  });

  it('lists the three controllers', () => {
    expect(PLAY_CONTROLLER_IDS).toEqual(['firstPerson', 'thirdPerson', 'isometric']);
  });

  it('falls back to PlayerSpawn eye/speed when play still at factory defaults', () => {
    const settings = resolvePlaySettings(
      { play: DEFAULT_WORLD_PLAY },
      { eyeHeight: 175, moveSpeed: 500 },
    );
    expect(settings.firstPerson.eyeHeight).toBe(175);
    expect(settings.moveSpeed).toBe(500);
  });

  it('keeps authored play eye/speed over spawn', () => {
    const settings = resolvePlaySettings(
      {
        play: normalizeWorldPlay({
          firstPerson: { eyeHeight: 140 },
          moveSpeed: 300,
        }),
      },
      { eyeHeight: 175, moveSpeed: 500 },
    );
    expect(settings.firstPerson.eyeHeight).toBe(140);
    expect(settings.moveSpeed).toBe(300);
  });
});
