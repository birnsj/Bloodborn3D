import { describe, expect, it } from 'vitest';
import {
  adjacentBefore,
  activeClipsAt,
  clipDuration,
  clipEnd,
  clipsForward,
  createClip,
  createSequence,
  findClip,
  framesToTimecode,
  sequenceDuration,
  timecodeToFrames,
  trackIsActive,
} from '../core/videoSequence.js';
import {
  addClip,
  addMarker,
  addTrackTo,
  deleteClips,
  extractRange,
  liftRange,
  moveClip,
  removeMarker,
  removeTrack,
  rippleDeleteClips,
  rippleTrim,
  rollEdit,
  setClipProps,
  setInOut,
  setSequenceProps,
  setTrackProps,
  setTransition,
  slideClip,
  slipClip,
  splitAtFrame,
  splitClipAt,
  trimClip,
} from '../core/videoSequenceEdit.js';

const clip = (assetId, start, inF, outF, src = 1000, extra = {}) => ({
  ...createClip({ assetId, startFrame: start, inFrame: inF, outFrame: outF, sourceFrames: src }),
  ...extra,
});

/** V1: A 0-100 (src 100..200), B 100-200 (src 300..400), C 200-250 (src 0..50 of 50). */
function fixture() {
  let seq = createSequence({ fps: 30, videoTracks: 2, audioTracks: 1 });
  const [v1] = seq.tracks;
  const a = clip('a', 0, 100, 200);
  const b = clip('b', 100, 300, 400);
  const c = clip('c', 200, 0, 50, 50);
  for (const x of [a, b, c]) seq = addClip(seq, v1.id, x);
  return { seq, v1: v1.id, v2: seq.tracks[1].id, a: a.id, b: b.id, c: c.id, audio: seq.tracks[2].id };
}

const ranges = (seq, trackId) => seq.tracks.find((t) => t.id === trackId).clips
  .map((c) => [c.startFrame, clipEnd(c)]);

function assertNoOverlap(seq) {
  for (const track of seq.tracks) {
    for (let i = 1; i < track.clips.length; i += 1) {
      expect(clipEnd(track.clips[i - 1])).toBeLessThanOrEqual(track.clips[i].startFrame);
    }
  }
}

describe('video sequence: time and queries', () => {
  it('formats and parses timecode', () => {
    expect(framesToTimecode(0, 30)).toBe('00:00:00:00');
    expect(framesToTimecode(30 * 61 + 7, 30)).toBe('00:01:01:07');
    expect(timecodeToFrames('00:01:01:07', 30)).toBe(30 * 61 + 7);
    expect(timecodeToFrames('1:07', 30)).toBe(37);
    expect(timecodeToFrames('45', 30)).toBe(45);
    expect(timecodeToFrames('x', 30)).toBeNull();
    expect(timecodeToFrames('', 30)).toBeNull();
  });

  it('reports durations, active clips, forward selection and mute/solo', () => {
    const { seq, v1, a, b, c } = fixture();
    expect(sequenceDuration(seq)).toBe(250);
    expect(clipDuration(findClip(seq, a).clip)).toBe(100);
    expect(activeClipsAt(seq, 120).map((h) => h.clip.id)).toEqual([b]);
    expect(activeClipsAt(seq, 250)).toEqual([]);
    expect(clipsForward(seq, 150, v1).sort()).toEqual([b, c].sort());
    const soloed = setTrackProps(seq, seq.tracks[1].id, { solo: true });
    expect(trackIsActive(soloed, soloed.tracks[0])).toBe(false);
    expect(trackIsActive(soloed, soloed.tracks[1])).toBe(true);
    const muted = setTrackProps(seq, v1, { muted: true });
    expect(trackIsActive(muted, muted.tracks[0])).toBe(false);
  });

  it('never mutates the sequence it is given', () => {
    const { seq, a } = fixture();
    const before = JSON.stringify(seq);
    trimClip(seq, a, 'end', 40);
    splitClipAt(seq, a, 50);
    setClipProps(seq, a, { speed: 2 });
    deleteClips(seq, [a]);
    expect(JSON.stringify(seq)).toBe(before);
  });
});

describe('video sequence: placing and moving', () => {
  it('overwrite trims and replaces what is underneath', () => {
    const { seq, v1, a, b } = fixture();
    const x = clip('x', 50, 0, 100);
    const next = addClip(seq, v1, x);
    assertNoOverlap(next);
    expect(ranges(next, v1).slice(0, 3)).toEqual([[0, 50], [50, 150], [150, 200]]);
    expect(findClip(next, a).clip.outFrame).toBe(150);
    expect(findClip(next, b).clip.inFrame).toBe(350);
  });

  it('insert splits the clip under the cut and pushes the rest right', () => {
    const { seq, v1, a, c } = fixture();
    const x = clip('x', 50, 0, 100);
    const next = addClip(seq, v1, x, { mode: 'insert' });
    assertNoOverlap(next);
    expect(ranges(next, v1)).toEqual([[0, 50], [50, 150], [150, 200], [200, 300], [300, 350]]);
    const second = next.tracks[0].clips[2];
    expect(second.inFrame).toBe(150);
    expect(second.id).not.toBe(a);
    expect(findClip(next, c).clip.startFrame).toBe(300);
  });

  it('insert on a cut does not split anything', () => {
    const { seq, v1 } = fixture();
    const next = addClip(seq, v1, clip('x', 100, 0, 30), { mode: 'insert' });
    expect(ranges(next, v1)).toEqual([[0, 100], [100, 130], [130, 230], [230, 280]]);
  });


  it('keeps video clips on video tracks and audio clips on audio tracks', () => {
    const { seq, v1, audio } = fixture();
    const sound = { ...clip('s', 0, 0, 90), media: 'audio' };
    expect(() => addClip(seq, v1, sound)).toThrow(/cannot go on/);
    expect(() => addClip(seq, audio, clip('v', 0, 0, 90))).toThrow(/cannot go on/);
    expect(addClip(seq, audio, sound).tracks[2].clips).toHaveLength(1);
  });

  it('refuses edits on a locked track', () => {
    const { seq, v1, a } = fixture();
    const locked = setTrackProps(seq, v1, { locked: true });
    expect(() => addClip(locked, v1, clip('x', 300, 0, 10))).toThrow(/locked/);
    expect(() => trimClip(locked, a, 'end', 10)).toThrow(/locked/);
    expect(() => deleteClips(locked, [a])).toThrow(/locked/);
  });

  it('moves a clip across tracks, overwriting the target, and drops its transition', () => {
    const { seq, v1, v2, a, b } = fixture();
    const withTransition = setTransition(seq, b, 'crossDissolve', 30);
    expect(findClip(withTransition, b).clip.transitionIn.frames).toBe(30);
    const moved = moveClip(withTransition, b, { startFrame: 40, trackId: v2 });
    expect(ranges(moved, v1)).toEqual([[0, 100], [200, 250]]);
    expect(ranges(moved, v2)).toEqual([[40, 140]]);
    expect(findClip(moved, b).clip.transitionIn).toBeNull();
    expect(findClip(moved, a).track.id).toBe(v1);
  });

  it('moving onto another clip overwrites it', () => {
    const { seq, v1, a, c } = fixture();
    const next = moveClip(seq, c, { startFrame: 50 });
    assertNoOverlap(next);
    expect(ranges(next, v1)).toEqual([[0, 50], [50, 100], [100, 200]]);
    expect(findClip(next, a).clip.outFrame).toBe(150);
  });
});

describe('video sequence: splitting, deleting, lift and extract', () => {
  it('splits one clip, and razors every clip under a frame', () => {
    const { seq, v1, a } = fixture();
    const one = splitClipAt(seq, a, 40);
    expect(ranges(one, v1).slice(0, 2)).toEqual([[0, 40], [40, 100]]);
    expect(one.tracks[0].clips[1].inFrame).toBe(140);
    expect(() => splitClipAt(seq, a, 0)).toThrow(/inside/);
    expect(() => splitClipAt(seq, a, 100)).toThrow(/inside/);

    let both = addClip(seq, seq.tracks[1].id, clip('y', 0, 0, 200));
    both = splitAtFrame(both, 60);
    expect(both.tracks[0].clips).toHaveLength(4);
    expect(both.tracks[1].clips).toHaveLength(2);
    const only = splitAtFrame(addClip(seq, seq.tracks[1].id, clip('y', 0, 0, 200)), 60, [v1]);
    expect(only.tracks[1].clips).toHaveLength(1);
  });

  it('delete leaves a gap, ripple delete closes it', () => {
    const { seq, v1, b, c } = fixture();
    expect(ranges(deleteClips(seq, [b]), v1)).toEqual([[0, 100], [200, 250]]);
    const closed = rippleDeleteClips(seq, [b]);
    expect(ranges(closed, v1)).toEqual([[0, 100], [100, 150]]);
    expect(findClip(closed, c).clip.startFrame).toBe(100);
    expect(ranges(rippleDeleteClips(seq, [seq.tracks[0].clips[0].id, b]), v1)).toEqual([[0, 50]]);
  });

  it('lift removes a range and keeps the gap; extract closes it', () => {
    const { seq, v1, b, c } = fixture();
    const lifted = liftRange(seq, 50, 150);
    expect(ranges(lifted, v1)).toEqual([[0, 50], [150, 200], [200, 250]]);
    const extracted = extractRange(seq, 50, 150);
    expect(ranges(extracted, v1)).toEqual([[0, 50], [50, 100], [100, 150]]);
    expect(findClip(extracted, c).clip.startFrame).toBe(100);
    expect(findClip(extracted, b).clip.inFrame).toBe(350);
    expect(() => liftRange(seq, 10, 10)).toThrow(/after/);
    const only = extractRange(addClip(seq, seq.tracks[1].id, clip('y', 0, 0, 300)), 50, 150, [v1]);
    expect(only.tracks[1].clips[0].startFrame).toBe(0);
    expect(clipEnd(only.tracks[1].clips[0])).toBe(300);
  });
});

describe('video sequence: trimming', () => {
  it('trims an end and stops at a neighbour and at the end of the source', () => {
    const { seq, a, b } = fixture();
    expect(findClip(trimClip(seq, a, 'end', 40), a).clip.outFrame).toBe(140);
    expect(clipEnd(findClip(trimClip(seq, a, 'end', 150), a).clip)).toBe(100);
    expect(clipEnd(findClip(trimClip(seq, b, 'end', 9999), b).clip)).toBe(200);
    const last = fixture();
    const lone = deleteClips(last.seq, [last.c]);
    expect(clipEnd(findClip(trimClip(lone, last.b, 'end', 9999), last.b).clip)).toBe(800);
    expect(clipEnd(findClip(trimClip(seq, a, 'end', -5), a).clip)).toBe(1);
  });

  it('trims a start without moving the tail, stops at neighbours and at the source start', () => {
    const { seq, b } = fixture();
    const next = trimClip(seq, b, 'start', 130);
    const hit = findClip(next, b).clip;
    expect([hit.startFrame, hit.inFrame, clipEnd(hit)]).toEqual([130, 330, 200]);
    expect(findClip(trimClip(seq, b, 'start', 60), b).clip.startFrame).toBe(100);
  });

  it('start trim cannot go earlier than the source allows', () => {
    let seq = createSequence({ videoTracks: 1, audioTracks: 1 });
    const x = clip('x', 50, 20, 120);
    seq = addClip(seq, seq.tracks[0].id, x);
    expect(findClip(trimClip(seq, x.id, 'start', 0), x.id).clip.startFrame).toBe(30);
    expect(findClip(trimClip(seq, x.id, 'start', 0), x.id).clip.inFrame).toBe(0);
  });

  it('ripple trim moves the clips after the edit', () => {
    const { seq, v1, b, c } = fixture();
    const shorter = rippleTrim(seq, b, 'end', 150);
    expect(ranges(shorter, v1)).toEqual([[0, 100], [100, 150], [150, 200]]);
    const longer = rippleTrim(seq, b, 'end', 220);
    expect(ranges(longer, v1)).toEqual([[0, 100], [100, 220], [220, 270]]);
    const head = rippleTrim(seq, b, 'start', 120);
    const hit = findClip(head, b).clip;
    expect([hit.startFrame, hit.inFrame, clipEnd(hit)]).toEqual([100, 320, 180]);
    expect(findClip(head, c).clip.startFrame).toBe(180);
  });

  it('rolling edit moves a cut and clamps it', () => {
    const { seq, a, b, c } = fixture();
    const next = rollEdit(seq, b, 120);
    expect(clipEnd(findClip(next, a).clip)).toBe(120);
    const hit = findClip(next, b).clip;
    expect([hit.startFrame, hit.inFrame, clipEnd(hit)]).toEqual([120, 320, 200]);
    expect(adjacentBefore(findClip(next, b).track, hit)?.id).toBe(a);
    const far = rollEdit(seq, b, 5000);
    expect(findClip(far, b).clip.startFrame).toBe(199);
    expect(findClip(rollEdit(seq, b, 0), b).clip.startFrame).toBe(1);
    const gap = deleteClips(seq, [a]);
    expect(() => rollEdit(gap, b, 120)).toThrow(/touch/);
    expect(findClip(next, c).clip.startFrame).toBe(200);
  });

  it('slip changes the source window only, within the source', () => {
    const { seq, b } = fixture();
    const next = slipClip(seq, b, 50);
    expect([findClip(next, b).clip.inFrame, findClip(next, b).clip.outFrame]).toEqual([350, 450]);
    expect(findClip(next, b).clip.startFrame).toBe(100);
    expect(findClip(slipClip(seq, b, -999), b).clip.inFrame).toBe(0);
    const far = findClip(slipClip(seq, b, 9999), b).clip;
    expect([far.inFrame, far.outFrame]).toEqual([900, 1000]);
  });

  it('slide moves a clip while its neighbours give and take', () => {
    const { seq, v1, a, b, c } = fixture();
    const next = slideClip(seq, b, 20);
    expect(ranges(next, v1)).toEqual([[0, 120], [120, 220], [220, 250]]);
    expect(findClip(next, a).clip.outFrame).toBe(220);
    expect(findClip(next, c).clip.inFrame).toBe(20);
    // C starts at the very beginning of its source, so it cannot grow earlier.
    expect(ranges(slideClip(seq, b, -20), v1)).toEqual([[0, 100], [100, 200], [200, 250]]);
    expect(ranges(slideClip(seq, b, 9999), v1)[2][0]).toBeLessThan(250);
  });
});

describe('video sequence: properties and transitions', () => {
  it('speed changes the length and pushes later clips only when it grows', () => {
    const { seq, v1, b, c } = fixture();
    const fast = setClipProps(seq, b, { speed: 2 });
    expect(clipDuration(findClip(fast, b).clip)).toBe(50);
    expect(findClip(fast, c).clip.startFrame).toBe(200);
    const slow = setClipProps(seq, b, { speed: 0.5 });
    expect(ranges(slow, v1)).toEqual([[0, 100], [100, 300], [300, 350]]);
    expect(() => setClipProps(seq, b, { speed: 9 })).toThrow(/Speed/);
    expect(() => setClipProps(seq, b, { volume: 99 })).toThrow(/Volume/);
    expect(() => setClipProps(seq, b, { opacity: 2 })).toThrow(/Opacity/);
  });

  it('clamps fades to the clip length', () => {
    const { seq, a } = fixture();
    const next = setClipProps(seq, a, { fadeInFrames: 80, fadeOutFrames: 80, volume: 0.5, opacity: 0.25, name: 'Opening' });
    const hit = findClip(next, a).clip;
    expect([hit.fadeInFrames, hit.fadeOutFrames]).toEqual([80, 20]);
    expect([hit.volume, hit.opacity, hit.name]).toEqual([0.5, 0.25, 'Opening']);
  });

  it('transitions need touching clips and spare source frames', () => {
    const { seq, a, b, c } = fixture();
    expect(findClip(setTransition(seq, b, 'crossDissolve', 30), b).clip.transitionIn)
      .toEqual({ type: 'crossDissolve', frames: 30 });
    expect(findClip(setTransition(seq, b, 'crossDissolve', 5000), b).clip.transitionIn.frames).toBe(200);
    expect(findClip(setTransition(seq, b, 'dipToBlack'), b).clip.transitionIn.frames).toBe(30);
    // C starts at the beginning of its source: nothing to dissolve with.
    expect(() => setTransition(seq, c, 'crossDissolve', 20)).toThrow(/spare source/);
    expect(findClip(setTransition(seq, c, 'dipToBlack', 20), c).clip.transitionIn.frames).toBe(20);
    expect(() => setTransition(seq, a, 'dipToBlack', 20)).toThrow(/touch/);
    expect(() => setTransition(seq, b, 'wipe', 20)).toThrow(/Unknown transition/);
    const cleared = setTransition(setTransition(seq, b, 'dipToBlack', 20), b, null);
    expect(findClip(cleared, b).clip.transitionIn).toBeNull();
  });

  it('a transition is dropped when its cut stops touching', () => {
    const { seq, v1, v2, a, b } = fixture();
    const withT = setTransition(seq, b, 'dipToBlack', 20);
    const parted = moveClip(withT, a, { startFrame: 0, trackId: v2 });
    expect(findClip(parted, b).clip.transitionIn).toBeNull();
    expect(ranges(parted, v1)).toEqual([[100, 200], [200, 250]]);
  });
});

describe('video sequence: tracks, markers and marks', () => {
  it('adds, renames and removes tracks, keeping one of each kind', () => {
    const { seq, v1, audio } = fixture();
    const more = addTrackTo(seq, 'video');
    expect(more.tracks.map((t) => t.name)).toEqual(['V1', 'V2', 'V3', 'A1']);
    expect(addTrackTo(seq, 'audio').tracks.map((t) => t.name)).toEqual(['V1', 'V2', 'A1', 'A2']);
    expect(() => removeTrack(seq, audio)).toThrow(/at least one audio/);
    expect(removeTrack(seq, v1).tracks).toHaveLength(2);
    expect(setTrackProps(seq, v1, { name: 'Main' }).tracks[0].name).toBe('Main');
    let many = seq;
    for (let i = 0; i < 20 && many.tracks.length < 16; i += 1) many = addTrackTo(many, 'audio');
    expect(() => addTrackTo(many, 'audio')).toThrow(/Too many/);
  });

  it('keeps markers sorted and In/Out in order', () => {
    const { seq } = fixture();
    let next = addMarker(seq, 90, 'late');
    next = addMarker(next, 10, 'early');
    expect(next.markers.map((m) => m.label)).toEqual(['early', 'late']);
    expect(removeMarker(next, next.markers[0].id).markers.map((m) => m.label)).toEqual(['late']);
    next = setInOut(next, { markIn: 50, markOut: 100 });
    expect([next.markIn, next.markOut]).toEqual([50, 100]);
    expect(setInOut(next, { markIn: 120 }).markOut).toBeNull();
    expect(setInOut(next, { markOut: 30 }).markIn).toBeNull();
    expect(setInOut(next, { markIn: null }).markIn).toBeNull();
  });

  it('changes the sequence name and size but validates them', () => {
    const { seq } = fixture();
    const next = setSequenceProps(seq, { name: 'Cut 2', width: 1280, height: 720 });
    expect([next.name, next.width, next.height]).toEqual(['Cut 2', 1280, 720]);
    expect(() => setSequenceProps(seq, { width: 4 })).toThrow(/width/);
  });
});
