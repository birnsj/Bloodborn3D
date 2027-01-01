// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assetsFixtureDir, levelFixturePath } from './helpers/fixturePaths.js';
import { classifyContentScope } from '../assets/projectEngineContent.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { createPlayAudio, playWorldSong } from '../runtime/play/playAudio.js';

export const LEVEL_SONG_ID = 'aud_39aa2003301e';

describe('World Settings song', () => {
  const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

  it('keeps the generated music in Engine Content/Sounds', () => {
    const entry = registry.assets.find((asset) => asset.id === LEVEL_SONG_ID);
    expect(entry).toMatchObject({
      kind: 'audio',
      name: 'Scary Strings',
      folder: 'Engine Content/Sounds',
      path: `Engine Content/Sounds/${LEVEL_SONG_ID}.mp3`,
    });
    expect(classifyContentScope(entry)).toBe('engine');
    expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/')))).toBe(true);
    expect(existsSync(path.join(
      assetsFixtureDir,
      'Project Content/Sounds/AI Assets',
      `${LEVEL_SONG_ID}.mp3`,
    ))).toBe(false);
  });

  it('plays Scary Strings on ragdoll-test-room', () => {
    const level = JSON.parse(readFileSync(levelFixturePath('ragdoll-test-room.json'), 'utf8'));
    expect(level.play.songAssetId).toBe(LEVEL_SONG_ID);
    expect(level.play.songLoop).toBe(true);
  });

  it('tracks a level songAssetId as a hard audio reference', () => {
    const refs = extractAssetReferences({
      play: { songAssetId: LEVEL_SONG_ID },
    }, { ownerId: 'level', ownerKind: 'level' });
    expect(refs.map((ref) => ref.targetId)).toContain(LEVEL_SONG_ID);
  });

  it('starts the authored song looping when Play audio starts', () => {
    const played = [];
    const audio = {
      play: (id) => played.push(`once:${id}`),
      playLoop: (id) => played.push(`loop:${id}`),
    };
    expect(playWorldSong(audio, { songAssetId: LEVEL_SONG_ID })).toBe(true);
    expect(playWorldSong(audio, { songAssetId: LEVEL_SONG_ID, songLoop: false })).toBe(true);
    expect(played).toEqual([`loop:${LEVEL_SONG_ID}`, `once:${LEVEL_SONG_ID}`]);
    expect(playWorldSong(audio, {})).toBe(false);
  });
});

describe('play audio loop', () => {
  const OriginalAudio = globalThis.Audio;

  afterEach(() => {
    if (OriginalAudio) globalThis.Audio = OriginalAudio;
    else delete globalThis.Audio;
  });

  it('loops the song and leaves one-shots unlooped', async () => {
    const clips = [];
    globalThis.Audio = class FakeAudio {
      constructor(url) {
        this.url = url;
        this.loop = false;
        clips.push(this);
      }
      addEventListener() {}
      play() { return Promise.resolve(); }
      pause() { this.paused = true; }
    };
    const audio = createPlayAudio({
      getAudioUrl: (id) => (id ? `/assets/${id}.mp3` : null),
    });
    expect(audio.play('aud_shot')).toBe(true);
    expect(audio.playLoop(LEVEL_SONG_ID)).toBe(true);
    expect(clips[0].loop).toBe(false);
    expect(clips[1].loop).toBe(true);
    audio.dispose();
    expect(clips[1].paused).toBe(true);
  });

  it('keeps a blocked song and starts it again on resume', async () => {
    const clips = [];
    globalThis.Audio = class FakeAudio {
      constructor(url) {
        this.url = url;
        this.loop = false;
        this.paused = true;
        this.playCalls = 0;
        clips.push(this);
      }
      addEventListener() {}
      play() {
        this.playCalls += 1;
        if (this.loop && this.playCalls === 1) {
          const err = new Error('blocked');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        this.paused = false;
        return Promise.resolve();
      }
      pause() { this.paused = true; }
    };
    const audio = createPlayAudio({
      getAudioUrl: (id) => (id ? `/assets/${id}.mp3` : null),
    });
    expect(audio.playLoop(LEVEL_SONG_ID)).toBe(true);
    await Promise.resolve();
    expect(clips[0].playCalls).toBe(1);
    expect(clips[0].paused).toBe(true);
    expect(audio.resume()).toBe(true);
    expect(clips[0].playCalls).toBe(2);
    expect(clips[0].paused).toBe(false);
    audio.dispose();
  });

  it('does not resume a blocked one-shot', async () => {
    const clips = [];
    globalThis.Audio = class FakeAudio {
      constructor() {
        this.loop = false;
        this.paused = true;
        this.playCalls = 0;
        clips.push(this);
      }
      addEventListener() {}
      play() {
        this.playCalls += 1;
        const err = new Error('blocked');
        err.name = 'NotAllowedError';
        return Promise.reject(err);
      }
      pause() { this.paused = true; }
    };
    const audio = createPlayAudio({
      getAudioUrl: (id) => (id ? `/assets/${id}.mp3` : null),
    });
    expect(audio.play('aud_shot')).toBe(true);
    await Promise.resolve();
    expect(audio.resume()).toBe(false);
    expect(clips[0].playCalls).toBe(1);
    audio.dispose();
  });
});

describe('play audio unlock', () => {
  const OriginalAudio = globalThis.Audio;

  afterEach(() => {
    if (OriginalAudio) globalThis.Audio = OriginalAudio;
    else delete globalThis.Audio;
  });

  it('starts a blocked song on the first pointer press', async () => {
    const clips = [];
    globalThis.Audio = class FakeAudio {
      constructor() {
        this.loop = false;
        this.paused = true;
        this.playCalls = 0;
        clips.push(this);
      }
      addEventListener() {}
      play() {
        this.playCalls += 1;
        if (this.playCalls === 1) {
          const err = new Error('blocked');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        this.paused = false;
        return Promise.resolve();
      }
      pause() { this.paused = true; }
    };
    const audio = createPlayAudio({
      getAudioUrl: (id) => (id ? `/assets/${id}.mp3` : null),
    });
    expect(audio.playLoop(LEVEL_SONG_ID)).toBe(true);
    await Promise.resolve();
    window.dispatchEvent(new Event('pointerdown'));
    expect(clips[0].playCalls).toBe(2);
    expect(clips[0].paused).toBe(false);
    audio.dispose();
  });
});
