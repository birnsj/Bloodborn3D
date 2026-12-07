import { describe, expect, it } from 'vitest';
import { clipEnd, createClip, createSequence } from '../core/videoSequence.js';
import { addClip, setClipProps, setTransition } from '../core/videoSequenceEdit.js';
import { SequenceDocument } from '../editor/videoEditor/SequenceDocument.js';
import { computeMonitorLayers, fitBox } from '../editor/videoEditor/monitorState.js';
import { beginClipGesture } from '../editor/videoEditor/timelineGestures.js';
import {
  EDGE_PX,
  contentFrames,
  hitZone,
  rulerTicks,
  snapClipStart,
  snapFrame,
  snapPoints,
  TAIL_FRAMES,
} from '../editor/videoEditor/timelineGeometry.js';

function twoClipDoc() {
  const doc = new SequenceDocument(createSequence({ videoTracks: 2, audioTracks: 1 }));
  const v1 = doc.sequence.tracks[0].id;
  const a = createClip({ assetId: 'a', startFrame: 0, inFrame: 100, outFrame: 190, sourceFrames: 400 });
  const b = createClip({ assetId: 'b', startFrame: 90, inFrame: 100, outFrame: 190, sourceFrames: 400 });
  doc.apply('add', (s) => addClip(addClip(s, v1, a), v1, b));
  return { doc, a, b, v1 };
}

const clipsOf = (doc, i = 0) => doc.sequence.tracks[i].clips;
const urlFor = (id) => `/assets/${id}.mp4`;

describe('timeline geometry', () => {
  it('snaps to the nearest edit point only within the pixel threshold', () => {
    const points = [0, 100, 200];
    expect(snapFrame(103, points, 2)).toEqual({ frame: 100, snapped: true });
    expect(snapFrame(110, points, 2)).toEqual({ frame: 110, snapped: false });
    // Zoomed out (1 px per frame) the same 9px reaches further.
    expect(snapFrame(108, points, 1)).toEqual({ frame: 100, snapped: true });
  });

  it('collects clip edges, playhead, markers and marks, skipping the clips being dragged', () => {
    const { doc, a } = twoClipDoc();
    doc.apply('mark', (s) => ({ ...s, markIn: 33, markOut: 77, markers: [{ id: 'm1', frame: 55, label: '' }] }));
    expect(snapPoints(doc.sequence, { playhead: 12 })).toEqual([0, 12, 33, 55, 77, 90, 180]);
    expect(snapPoints(doc.sequence, { exclude: [a.id] })).toEqual([0, 33, 55, 77, 90, 180]);
  });

  it('snaps a moving clip by either edge', () => {
    // End at 148 is 2 frames from 150 (within 9px at 4px/frame): the clip start follows to 100.
    expect(snapClipStart(98, 50, [0, 150], 4)).toEqual({ frame: 100, snapped: true });
    // Start at 2 is 2 frames from 0.
    expect(snapClipStart(2, 50, [0, 150], 4)).toEqual({ frame: 0, snapped: true });
    expect(snapClipStart(97, 50, [0, 150], 4).snapped).toBe(false);
    expect(snapClipStart(10, 50, [0, 150], 4).snapped).toBe(false);
  });

  it('tells the edges of a clip from its body, and small clips stay grabbable', () => {
    expect(hitZone(2, 100)).toBe('start');
    expect(hitZone(100 - 2, 100)).toBe('end');
    expect(hitZone(50, 100)).toBe('body');
    expect(hitZone(EDGE_PX + 1, 100)).toBe('body');
    expect(hitZone(10, 12)).toBe('end');
    expect(hitZone(2, 12)).toBe('start');
  });

  it('puts ruler labels at least ~90px apart at any zoom', () => {
    for (const ppf of [0.1, 0.5, 2, 8, 30]) {
      const major = rulerTicks(ppf, 30, 0, 6000).filter((t) => t.major);
      if (major.length > 1) expect((major[1].frame - major[0].frame) * ppf).toBeGreaterThanOrEqual(89);
    }
  });

  it('keeps room after the last clip and fills the view', () => {
    expect(contentFrames(100, 50)).toBe(100 + TAIL_FRAMES);
    expect(contentFrames(10, 5000)).toBe(5000);
  });
});

describe('program monitor sizing', () => {
  it('letterboxes to the sequence ratio inside the stage', () => {
    expect(fitBox(1000, 400, 16 / 9)).toEqual({ w: 711, h: 400 });
    expect(fitBox(400, 1000, 16 / 9)).toEqual({ w: 400, h: 225 });
    expect(fitBox(0, 400, 16 / 9)).toEqual({ w: 0, h: 0 });
  });
});

describe('program monitor layers', () => {
  it('a single clip plays at the right source time and speed', () => {
    const { doc } = twoClipDoc();
    const [layer] = computeMonitorLayers(doc.sequence, 30, urlFor);
    expect(layer).toMatchObject({ kind: 'video', src: '/assets/a.mp4', rate: 1, opacity: 1 });
    expect(layer.time).toBeCloseTo((100 + 30) / 30, 5);
  });

  it('shows nothing in a gap and skips sources it cannot find', () => {
    const { doc } = twoClipDoc();
    expect(computeMonitorLayers(doc.sequence, 500, urlFor)).toEqual([]);
    expect(computeMonitorLayers(doc.sequence, 30, () => null)).toEqual([]);
  });

  it('hidden and not-soloed tracks are silent and invisible', () => {
    const { doc } = twoClipDoc();
    const v2 = doc.sequence.tracks[1].id;
    doc.apply('v2', (s) => addClip(s, v2, createClip({ assetId: 'c', startFrame: 0, inFrame: 0, outFrame: 60, sourceFrames: 60 })));
    expect(computeMonitorLayers(doc.sequence, 10, urlFor)).toHaveLength(2);
    const soloed = { ...doc.sequence, tracks: doc.sequence.tracks.map((t, i) => (i === 1 ? { ...t, solo: true } : t)) };
    expect(computeMonitorLayers(soloed, 10, urlFor).map((l) => l.src)).toEqual(['/assets/c.mp4']);
    const muted = { ...doc.sequence, tracks: doc.sequence.tracks.map((t, i) => (i === 1 ? { ...t, muted: true } : t)) };
    expect(computeMonitorLayers(muted, 10, urlFor).map((l) => l.src)).toEqual(['/assets/a.mp4']);
  });

  it('higher tracks stack above lower ones', () => {
    const { doc } = twoClipDoc();
    const v2 = doc.sequence.tracks[1].id;
    doc.apply('v2', (s) => addClip(s, v2, createClip({ assetId: 'c', startFrame: 0, inFrame: 0, outFrame: 60, sourceFrames: 60 })));
    const layers = computeMonitorLayers(doc.sequence, 10, urlFor);
    const z = (src) => layers.find((l) => l.src === src).z;
    expect(z('/assets/c.mp4')).toBeGreaterThan(z('/assets/a.mp4'));
  });

  it('clip opacity, volume and fades reach the layer', () => {
    const { doc, a } = twoClipDoc();
    doc.apply('props', (s) => setClipProps(s, a.id, { opacity: 0.5, volume: 0.25, fadeInFrames: 10 }));
    const at0 = computeMonitorLayers(doc.sequence, 0, urlFor)[0];
    const at20 = computeMonitorLayers(doc.sequence, 20, urlFor)[0];
    expect(at0.opacity).toBeLessThan(0.1);
    expect(at20.opacity).toBeCloseTo(0.5, 5);
    expect(at20.volume).toBeCloseTo(0.25, 5);
  });

  it('a Cross Dissolve shows both clips around the cut and blends them', () => {
    const { doc, b } = twoClipDoc();
    doc.apply('dissolve', (s) => setTransition(s, b.id, 'crossDissolve', 20));
    const before = computeMonitorLayers(doc.sequence, 85, urlFor);
    const after = computeMonitorLayers(doc.sequence, 95, urlFor);
    expect(before.map((l) => l.src).sort()).toEqual(['/assets/a.mp4', '/assets/b.mp4']);
    expect(after.map((l) => l.src).sort()).toEqual(['/assets/a.mp4', '/assets/b.mp4']);
    const incoming = (layers) => layers.find((l) => l.src === '/assets/b.mp4');
    expect(incoming(before).opacity).toBeLessThan(incoming(after).opacity);
    expect(computeMonitorLayers(doc.sequence, 70, urlFor)).toHaveLength(1);
    expect(computeMonitorLayers(doc.sequence, 110, urlFor)).toHaveLength(1);
  });

  it('Dip to Black fades one clip out and the next in around the cut', () => {
    const { doc, b } = twoClipDoc();
    doc.apply('dip', (s) => setTransition(s, b.id, 'dipToBlack', 20));
    const opacityAt = (f) => computeMonitorLayers(doc.sequence, f, urlFor)[0].opacity;
    expect(opacityAt(89)).toBeLessThan(0.2);
    expect(opacityAt(90)).toBeLessThan(0.2);
    expect(opacityAt(70)).toBe(1);
    expect(opacityAt(120)).toBe(1);
    expect(computeMonitorLayers(doc.sequence, 89, urlFor)).toHaveLength(1);
  });
});

describe('timeline gestures', () => {
  const begin = (doc, over) => beginClipGesture({
    tool: 'select', zone: 'body', pointerFrame: 50, selection: [], ppf: 4, snapOn: false, playhead: 0, doc, ...over,
  });

  it('dragging a clip moves it and is ONE undo step', () => {
    const { doc, b } = twoClipDoc();
    const steps = doc.history.undoStack.length;
    const g = begin(doc, { clipId: b.id, pointerFrame: 100 });
    g.update({ frame: 110, trackId: null });
    g.update({ frame: 130, trackId: null });
    expect(clipsOf(doc)[1].startFrame).toBe(120);
    g.end();
    expect(doc.history.undoStack.length).toBe(steps + 1);
    doc.undo();
    expect(clipsOf(doc)[1].startFrame).toBe(90);
  });

  it('dragging to another track of the same kind moves it there', () => {
    const { doc, b } = twoClipDoc();
    const v2 = doc.sequence.tracks[1].id;
    const g = begin(doc, { clipId: b.id, pointerFrame: 100 });
    g.update({ frame: 100, trackId: v2 });
    g.end();
    expect(clipsOf(doc, 1).map((c) => c.id)).toEqual([b.id]);
  });

  it('cancel puts everything back', () => {
    const { doc, b } = twoClipDoc();
    const g = begin(doc, { clipId: b.id, pointerFrame: 100 });
    g.update({ frame: 140, trackId: null });
    g.cancel();
    expect(clipsOf(doc)[1].startFrame).toBe(90);
  });

  it('snaps a moved clip to a neighbour edge', () => {
    const { doc, b } = twoClipDoc();
    // Free move: 90 -> 138 touches no edit point.
    const g = begin(doc, { clipId: b.id, pointerFrame: 100, snapOn: true });
    g.update({ frame: 148, trackId: null });
    g.end();
    expect(clipsOf(doc)[1].startFrame).toBe(138);
    // Dropped 2 frames from the first clip's end, it snaps back to touching it.
    const g2 = begin(doc, { clipId: b.id, pointerFrame: 148, snapOn: true });
    g2.update({ frame: 148 - 46, trackId: null });
    g2.end();
    expect(clipsOf(doc)[1].startFrame).toBe(90);
  });

  it('trims an edge with the Selection tool', () => {
    const { doc, a } = twoClipDoc();
    const g = begin(doc, { clipId: a.id, zone: 'end', pointerFrame: 90 });
    g.update({ frame: 60 });
    g.end();
    expect(clipEnd(clipsOf(doc)[0])).toBe(60);
  });

  it('ripple trim moves the later clips', () => {
    const { doc, a } = twoClipDoc();
    const g = begin(doc, { tool: 'ripple', clipId: a.id, zone: 'end', pointerFrame: 90 });
    g.update({ frame: 70 });
    g.end();
    expect(clipEnd(clipsOf(doc)[0])).toBe(70);
    expect(clipsOf(doc)[1].startFrame).toBe(70);
    expect(clipEnd(clipsOf(doc)[1])).toBe(160);
  });

  it('rolling edit moves the cut and keeps the total length', () => {
    const { doc, a, b } = twoClipDoc();
    const g = begin(doc, { tool: 'roll', clipId: a.id, zone: 'end', pointerFrame: 90 });
    g.update({ frame: 75 });
    g.end();
    const [first, second] = clipsOf(doc);
    expect(clipEnd(first)).toBe(75);
    expect(second.startFrame).toBe(75);
    expect(clipEnd(second)).toBe(180);
    expect(second.id).toBe(b.id);
    // Picking the cut from the right-hand clip's start edge does the same.
    const g2 = begin(doc, { tool: 'roll', clipId: b.id, zone: 'start', pointerFrame: 75 });
    g2.update({ frame: 85 });
    g2.end();
    expect(clipsOf(doc)[1].startFrame).toBe(85);
  });

  it('slip changes the source range, not the position or length', () => {
    const { doc, a } = twoClipDoc();
    const g = begin(doc, { tool: 'slip', clipId: a.id, pointerFrame: 40 });
    g.update({ frame: 50 });
    g.end();
    const clip = clipsOf(doc)[0];
    expect([clip.startFrame, clip.outFrame - clip.inFrame]).toEqual([0, 90]);
    expect(clip.inFrame).toBe(90);
  });

  it('slide moves a clip between its neighbours', () => {
    const { doc, v1 } = twoClipDoc();
    const c = createClip({ assetId: 'c', startFrame: 180, inFrame: 0, outFrame: 60, sourceFrames: 300 });
    doc.apply('add c', (s) => addClip(s, v1, c));
    const b = clipsOf(doc)[1];
    const g = begin(doc, { tool: 'slide', clipId: b.id, pointerFrame: 100 });
    g.update({ frame: 110 });
    g.end();
    const [first, mid, last] = clipsOf(doc);
    expect(mid.startFrame).toBe(100);
    expect(clipEnd(first)).toBe(100);
    expect(last.startFrame).toBe(190);
    expect(clipEnd(mid) - mid.startFrame).toBe(90);
  });

  it('tools with nothing to do at that spot return no gesture', () => {
    const { doc, a } = twoClipDoc();
    expect(begin(doc, { tool: 'ripple', clipId: a.id, zone: 'body' })).toBeNull();
    expect(begin(doc, { tool: 'razor', clipId: a.id })).toBeNull();
    expect(begin(doc, { tool: 'hand', clipId: a.id })).toBeNull();
    expect(begin(doc, { tool: 'select', clipId: 'ghost' })).toBeNull();
  });

  it('a rejected position keeps the last good result and never throws', () => {
    const { doc, a } = twoClipDoc();
    const v1 = doc.sequence.tracks[0].id;
    doc.apply('lock', (s) => ({ ...s, tracks: s.tracks.map((t) => (t.id === v1 ? { ...t, locked: true } : t)) }));
    const g = begin(doc, { clipId: a.id, pointerFrame: 10 });
    expect(() => g.update({ frame: 40, trackId: null })).not.toThrow();
    g.end();
    expect(clipsOf(doc)[0].startFrame).toBe(0);
  });
});
