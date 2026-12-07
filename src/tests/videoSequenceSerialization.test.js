import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SEQUENCE_SCHEMA_VERSION,
  SequenceError,
  createClip,
  createSequence,
  normalizeSequence,
  sequenceAssetIds,
} from '../core/videoSequence.js';
import { addClip, addMarker, setClipProps, setInOut, setTransition } from '../core/videoSequenceEdit.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function sample() {
  let seq = createSequence({ name: 'Cut', fps: 24, width: 1280, height: 720 });
  const v1 = seq.tracks[0].id;
  const a = createClip({ assetId: 'vid_a', startFrame: 0, inFrame: 100, outFrame: 200, sourceFrames: 1000 });
  const b = createClip({ assetId: 'vid_b', startFrame: 100, inFrame: 300, outFrame: 400, sourceFrames: 1000 });
  seq = addClip(addClip(seq, v1, a), v1, b);
  seq = setTransition(seq, b.id, 'crossDissolve', 24);
  seq = setClipProps(seq, a.id, { fadeInFrames: 10, volume: 0.5 });
  seq = addMarker(seq, 30, 'beat');
  seq = setInOut(seq, { markIn: 10, markOut: 90 });
  const sound = { ...createClip({ assetId: 'aud_s', media: 'audio', outFrame: 120 }), startFrame: 0 };
  return addClip(seq, seq.tracks.find((t) => t.kind === 'audio').id, sound);
}

const raw = () => JSON.parse(JSON.stringify(sample()));

describe('video sequence: serialization', () => {
  it('round-trips through JSON unchanged', () => {
    const seq = sample();
    expect(normalizeSequence(JSON.parse(JSON.stringify(seq)))).toEqual(seq);
    expect(seq.schemaVersion).toBe(SEQUENCE_SCHEMA_VERSION);
    expect(sequenceAssetIds(seq).sort()).toEqual(['aud_s', 'vid_a', 'vid_b']);
  });

  it('is plain engine-neutral data: no functions, no class instances', () => {
    const text = JSON.stringify(sample());
    expect(JSON.parse(text)).toEqual(sample().constructor === Object ? JSON.parse(text) : null);
    expect(text).not.toMatch(/THREE|HTMLVideo|function/);
  });

  it('rejects structurally bad data', () => {
    const bad = (mutate, pattern) => {
      const data = raw();
      mutate(data);
      expect(() => normalizeSequence(data)).toThrow(pattern);
    };
    expect(() => normalizeSequence(null)).toThrow(SequenceError);
    expect(() => normalizeSequence([])).toThrow(/object/);
    bad((d) => { d.schemaVersion = 99; }, /schemaVersion/);
    bad((d) => { d.fps = 0; }, /fps/);
    bad((d) => { d.fps = 500; }, /fps/);
    bad((d) => { d.width = 1.5; }, /width/);
    bad((d) => { d.height = 99999; }, /too large/);
    bad((d) => { d.tracks[0].kind = 'subtitle'; }, /track kind/);
    bad((d) => { d.tracks = 'nope'; }, /tracks/);
    bad((d) => { d.tracks.push(...Array(20).fill(d.tracks[0])); }, /too many/);
    bad((d) => { d.tracks[0].clips[0].startFrame = 1.5; }, /Clip start/);
    bad((d) => { d.tracks[0].clips[0].startFrame = -3; }, /Clip start/);
    bad((d) => { d.tracks[0].clips[0].outFrame = d.tracks[0].clips[0].inFrame; }, /out point/);
    bad((d) => { d.tracks[0].clips[0].speed = 10; }, /speed/);
    bad((d) => { d.tracks[0].clips[0].volume = -1; }, /volume/);
    bad((d) => { d.tracks[0].clips[0].opacity = 3; }, /opacity/);
    bad((d) => { d.tracks[0].clips[0].assetId = ''; }, /asset id/);
    bad((d) => { d.tracks[0].clips[0].media = 'text'; }, /media/);
    bad((d) => { d.tracks[0].clips[1].transitionIn.type = 'wipe'; }, /transition/i);
    bad((d) => { d.tracks[0].clips[1].id = d.tracks[0].clips[0].id; }, /Duplicate/);
    bad((d) => { d.markers[0].frame = 'x'; }, /Marker/);
    bad((d) => { d.markIn = 100; d.markOut = 50; }, /Mark out/);
  });

  it('rejects overlapping clips on one track', () => {
    const data = raw();
    data.tracks[0].clips[1].startFrame = 50;
    expect(() => normalizeSequence(data)).toThrow(/overlap/);
  });

  it('drops a transition that no longer fits instead of failing', () => {
    const data = raw();
    data.tracks[0].clips[1].inFrame = 0;
    data.tracks[0].clips[1].outFrame = 100;
    const seq = normalizeSequence(data);
    expect(seq.tracks[0].clips[1].transitionIn).toBeNull();
  });

  it('sorts clips and keeps defaults for missing optional fields', () => {
    const data = raw();
    data.tracks[0].clips.reverse();
    delete data.tracks[0].clips[0].hasAudio;
    delete data.tracks[0].clips[0].speed;
    const seq = normalizeSequence(data);
    expect(seq.tracks[0].clips.map((c) => c.startFrame)).toEqual([0, 100]);
    expect(seq.tracks[0].clips.every((c) => c.speed === 1 && c.hasAudio === true)).toBe(true);
  });

  it('the model files stay engine-neutral', () => {
    for (const file of ['../core/videoSequence.js', '../core/videoSequenceEdit.js']) {
      const text = fs.readFileSync(path.resolve(HERE, file), 'utf8');
      expect(text).not.toMatch(/from ['"](three|react|node:)/);
    }
  });
});
