import { describe, expect, it } from 'vitest';
import { createClip, createSequence } from '../core/videoSequence.js';
import { addClip, setTrackProps, setTransition } from '../core/videoSequenceEdit.js';
import { VideoEditError } from '../providers/video/ffmpegArgs.js';
import { buildTimelineRenderArgv, fpsText, renderSpan } from '../dev/video/ffmpegTimelineArgs.js';

const ASSETS = {
  vid_a: { path: 'C:/p/a.mp4', hasAudio: true },
  vid_b: { path: 'C:/p/b.mp4', hasAudio: true },
  aud_1: { path: 'C:/p/s.wav', hasAudio: true },
};

function build(seq, overrides = {}) {
  return buildTimelineRenderArgv(seq, { assets: ASSETS, outputPath: 'C:/tmp/out.mp4', ...overrides });
}

function twoClips({ transition = null, frames = 20, aOpts = {}, bOpts = {} } = {}) {
  let seq = createSequence({ videoTracks: 1, audioTracks: 1 });
  const v1 = seq.tracks[0].id;
  const a = createClip({ assetId: 'vid_a', startFrame: 0, inFrame: 0, outFrame: 90, sourceFrames: 300, ...aOpts });
  const b = createClip({ assetId: 'vid_b', startFrame: 90, inFrame: 100, outFrame: 190, sourceFrames: 300, ...bOpts });
  seq = addClip(seq, v1, a);
  seq = addClip(seq, v1, b);
  if (transition) seq = setTransition(seq, b.id, transition, frames);
  return { seq, a, b, v1 };
}

const graphOf = (plan) => plan.argv[plan.argv.indexOf('-filter_complex') + 1];

describe('timeline render: frame rate text', () => {
  it('is exact for NTSC rates and plain otherwise', () => {
    expect(fpsText(29.97)).toBe('30000/1001');
    expect(fpsText(23.976)).toBe('24000/1001');
    expect(fpsText(30)).toBe('30');
    expect(fpsText(25)).toBe('25');
  });
});

describe('timeline render: argv', () => {
  it('rejects an empty sequence and a clip whose file is unknown', () => {
    expect(() => build(createSequence())).toThrow(/empty/i);
    const { seq } = twoClips();
    expect(() => build(seq, { assets: { vid_a: ASSETS.vid_a } })).toThrow(VideoEditError);
  });

  it('builds a black base, trims each clip, overlays in track order and maps the output', () => {
    const { seq } = twoClips();
    const plan = build(seq);
    const graph = graphOf(plan);
    expect(plan.durationSec).toBe(6);
    expect(plan.videoClips).toBe(2);
    expect(graph).toMatch(/^color=c=black:s=1920x1080:r=30:d=6,format=yuv420p\[base\]/);
    expect(graph).toContain('[0:v]trim=start=0:end=3,setpts=(PTS-STARTPTS)/1');
    expect(graph).toContain('[1:v]trim=start=3.333333:end=6.333333');
    expect(graph).toContain("[base][v0]overlay=eof_action=pass:enable='between(t,0,3)'[o0]");
    expect(graph).toContain("[o0][v1]overlay=eof_action=pass:enable='between(t,3,6)'[o1]");
    expect(graph).toContain('[o1]format=yuv420p[vout]');
    expect(plan.argv.slice(0, 8)).toEqual(['-y', '-hide_banner', '-loglevel', 'error', '-nostdin', '-progress', 'pipe:1', '-nostats']);
    expect(plan.argv.filter((a) => a === '-i')).toHaveLength(2);
    expect(plan.argv).toContain('[vout]');
    expect(plan.argv.at(-1)).toBe('C:/tmp/out.mp4');
  });

  it('passes every argument as a separate string (no shell involved)', () => {
    const { seq } = twoClips();
    const plan = build(seq, { outputPath: 'C:/my videos/out.mp4' });
    expect(plan.argv.every((a) => typeof a === 'string')).toBe(true);
    expect(plan.argv.at(-1)).toBe('C:/my videos/out.mp4');
  });

  it('retimes picture and sound for a speed change', () => {
    const { seq } = twoClips({ aOpts: { speed: 2 } });
    const graph = graphOf(build(seq));
    expect(graph).toContain('setpts=(PTS-STARTPTS)/2');
    expect(graph).toContain('atempo=2');
  });

  it('chains atempo for speeds outside 0.5 to 2', () => {
    const { seq } = twoClips({ aOpts: { speed: 4 } });
    expect(graphOf(build(seq))).toContain('atempo=2,atempo=2');
  });

  it('applies opacity, volume and fades', () => {
    const { seq } = twoClips({ aOpts: { opacity: 0.5, volume: 2 } });
    const withFades = { ...seq, tracks: seq.tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c, i) => (i === 0 ? { ...c, fadeInFrames: 15, fadeOutFrames: 30 } : c)),
    })) };
    const graph = graphOf(build(withFades));
    expect(graph).toContain('colorchannelmixer=aa=0.5');
    expect(graph).toContain('volume=2');
    expect(graph).toContain('fade=t=in:st=0:d=0.5:alpha=1');
    expect(graph).toContain('fade=t=out:st=2:d=1:alpha=1');
    expect(graph).toContain('afade=t=in:st=0:d=0.5');
    expect(graph).toContain('afade=t=out:st=2:d=1');
  });

  it('mixes the sound of video clips and audio-track clips, delayed to their start', () => {
    let { seq } = twoClips();
    const a1 = seq.tracks.find((t) => t.kind === 'audio').id;
    seq = addClip(seq, a1, createClip({ assetId: 'aud_1', media: 'audio', startFrame: 30, inFrame: 0, outFrame: 60, sourceFrames: 60 }));
    const plan = build(seq);
    const graph = graphOf(plan);
    expect(plan.audioClips).toBe(3);
    expect(graph).toContain('adelay=1000:all=1');
    expect(graph).toContain('amix=inputs=3:duration=longest:normalize=0,apad=whole_dur=6[aout]');
    expect(plan.argv).toContain('[aout]');
    expect(plan.argv).toContain('aac');
  });

  it('leaves out audio when no clip has sound', () => {
    const { seq } = twoClips({ aOpts: { hasAudio: false }, bOpts: { hasAudio: false } });
    const plan = build(seq);
    expect(plan.audioClips).toBe(0);
    expect(plan.argv).not.toContain('[aout]');
    expect(plan.argv).not.toContain('-c:a');
  });

  it('skips the sound of a file the probe found silent, even if the clip says it has sound', () => {
    const { seq } = twoClips();
    const plan = build(seq, { assets: { ...ASSETS, vid_b: { path: 'C:/p/b.mp4', hasAudio: false } } });
    expect(plan.audioClips).toBe(1);
  });

  it('leaves out hidden tracks', () => {
    const { seq, v1 } = twoClips();
    const hidden = setTrackProps(seq, v1, { muted: true });
    expect(() => build(hidden)).not.toThrow();
    const plan = build(hidden);
    expect(plan.videoClips).toBe(0);
    expect(plan.audioClips).toBe(0);
  });

  it('keeps even output dimensions', () => {
    const { seq } = twoClips();
    const odd = { ...seq, width: 1281, height: 721 };
    const plan = build(odd);
    expect(plan.width).toBe(1280);
    expect(plan.height).toBe(720);
    expect(graphOf(plan)).toContain('s=1280x720');
  });
});

describe('timeline render: transitions', () => {
  it('Cross Dissolve pulls the incoming clip earlier and lets the outgoing clip run on', () => {
    const { seq, a, b, v1 } = twoClips({ transition: 'crossDissolve', frames: 20 });
    const track = seq.tracks.find((t) => t.id === v1);
    const clipB = track.clips.find((c) => c.id === b.id);
    const clipA = track.clips.find((c) => c.id === a.id);
    expect(renderSpan(track, clipB)).toMatchObject({ startF: 80, endF: 180, srcIn: 90, srcOut: 190 });
    expect(renderSpan(track, clipA)).toMatchObject({ startF: 0, endF: 100, srcIn: 0, srcOut: 100 });
    const graph = graphOf(build(seq));
    // Incoming clip: starts 10 frames early and fades its alpha in over the whole 20 frames.
    expect(graph).toContain('[1:v]trim=start=3:end=6.333333');
    expect(graph).toContain('fade=t=in:st=0:d=0.666667:alpha=1');
    expect(graph).toContain('setpts=PTS+2.666667/TB');
    // Outgoing clip keeps playing 10 frames past the cut underneath.
    expect(graph).toContain('[0:v]trim=start=0:end=3.333333');
    expect(graph).toContain("between(t,0,3.333333)");
  });

  it('Dip to Black fades the outgoing clip out and the incoming clip in without extending either', () => {
    const { seq, a, b, v1 } = twoClips({ transition: 'dipToBlack', frames: 20 });
    const track = seq.tracks.find((t) => t.id === v1);
    expect(renderSpan(track, track.clips.find((c) => c.id === a.id)).ramps).toEqual([{ dir: 'out', st: 80, d: 10 }]);
    expect(renderSpan(track, track.clips.find((c) => c.id === b.id))).toMatchObject({
      startF: 90, endF: 180, ramps: [{ dir: 'in', st: 0, d: 10 }],
    });
    const graph = graphOf(build(seq));
    expect(graph).toContain('fade=t=out:st=2.666667:d=0.333333:alpha=1');
    expect(graph).toContain('fade=t=in:st=0:d=0.333333:alpha=1');
  });

  it('does not dim the extra tail of an outgoing clip with its own fade-out', () => {
    const { seq, a, v1 } = twoClips({ transition: 'crossDissolve', frames: 20 });
    const faded = { ...seq, tracks: seq.tracks.map((t) => ({
      ...t, clips: t.clips.map((c) => (c.id === a.id ? { ...c, fadeOutFrames: 15 } : c)),
    })) };
    const track = faded.tracks.find((t) => t.id === v1);
    expect(renderSpan(track, track.clips.find((c) => c.id === a.id)).ramps).toEqual([]);
  });
});
