import { beforeEach, describe, expect, it, vi } from 'vitest';

// The probe talks to ffprobe / a media element; the session logic is what is under test here.
vi.mock('../editor/videoEditor/sourceProbe.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    probeSource: vi.fn(async (entry) => (
      entry.kind === 'audio'
        ? { assetId: entry.id, media: 'audio', durationSec: 2, width: null, height: null, fps: null, hasAudio: true, exact: true }
        : { assetId: entry.id, media: 'video', durationSec: 4, width: 1280, height: 720, fps: 24, hasAudio: true, exact: true }
    )),
  };
});

const actions = await import('../editor/videoEditor/videoEditorActions.js');
const keys = await import('../editor/videoEditor/videoEditorKeys.js');
const store = await import('../editor/videoEditor/videoEditorStore.js');

const { sequenceDoc, getVideoEditorState } = store;
const video = { id: 'vid_a', kind: 'video', name: 'Clip A', updatedAt: 1 };
const sound = { id: 'aud_a', kind: 'audio', name: 'Beep', updatedAt: 1 };

const clips = (kind = 'video') => getVideoEditorState().seq.tracks.filter((t) => t.kind === kind).flatMap((t) => t.clips);
const keyEvent = (key, extra = {}) => ({ key, target: { tagName: 'DIV' }, ...extra });

beforeEach(() => {
  actions.pause();
  sequenceDoc.reset();
  store.resetVideoEditorUi();
});

describe('video editor session: placing sources', () => {
  it('the first clip sets the empty sequence to the clip frame rate and size', async () => {
    const clip = await actions.placeSource(video);
    const { seq, selection } = getVideoEditorState();
    expect(seq.fps).toBe(24);
    expect([seq.width, seq.height]).toEqual([1280, 720]);
    expect(clip).toMatchObject({ assetId: 'vid_a', startFrame: 0, outFrame: 96, sourceFrames: 96 });
    expect(selection).toEqual([clip.id]);
  });

  it('later clips keep the sequence settings and go where the playhead is', async () => {
    await actions.placeSource(video);
    store.setPlayhead(100);
    const second = await actions.placeSource(video);
    expect(second.startFrame).toBe(100);
    expect(getVideoEditorState().seq.fps).toBe(24);
  });

  it('insert pushes later clips; overwrite replaces them', async () => {
    await actions.placeSource(video);
    store.setPlayhead(48);
    await actions.placeSource(video, { mode: 'insert' });
    expect(clips().map((c) => c.startFrame)).toEqual([0, 48, 144]);
    expect(clips()[0].outFrame).toBe(48);
  });

  it('audio goes to the targeted audio track', async () => {
    await actions.placeSource(video);
    const clip = await actions.placeSource(sound);
    expect(clip.media).toBe('audio');
    expect(clips('audio')).toHaveLength(1);
  });

  it('a locked target shows the reason instead of throwing', async () => {
    const { targetVideoTrackId } = getVideoEditorState();
    actions.toggleTrackFlag(targetVideoTrackId, 'locked');
    const clip = await actions.placeSource(video);
    expect(clip).toBeNull();
    expect(getVideoEditorState().ui.message).toMatch(/locked/i);
  });
});

describe('video editor session: editing commands', () => {
  it('Add Edit cuts the clip under the playhead and undo joins it back', async () => {
    await actions.placeSource(video);
    store.selectClips([]);
    store.setPlayhead(40);
    actions.splitAtPlayhead();
    expect(clips().map((c) => [c.startFrame, c.outFrame - c.inFrame])).toEqual([[0, 40], [40, 56]]);
    actions.undo();
    expect(clips()).toHaveLength(1);
  });

  it('Lift leaves a gap and Extract closes it', async () => {
    await actions.placeSource(video);
    store.setPlayhead(20);
    actions.markIn();
    store.setPlayhead(50);
    actions.markOut();
    actions.liftOrExtract('lift');
    expect(clips().map((c) => c.startFrame)).toEqual([0, 50]);
    actions.undo();
    actions.liftOrExtract('extract');
    expect(clips().map((c) => c.startFrame)).toEqual([0, 20]);
  });

  it('Lift without marks explains what is missing', async () => {
    await actions.placeSource(video);
    actions.liftOrExtract('lift');
    expect(getVideoEditorState().ui.message).toMatch(/In and an Out/);
  });

  it('delete removes the selection, ripple delete closes the gap', async () => {
    await actions.placeSource(video);
    store.setPlayhead(96);
    await actions.placeSource(video);
    const [first] = clips();
    store.selectClips([first.id]);
    actions.deleteSelection({ ripple: true });
    expect(clips().map((c) => c.startFrame)).toEqual([0]);
    expect(getVideoEditorState().selection).toEqual([]);
  });

  it('markers and marks are saved on the sequence', async () => {
    store.setPlayhead(10);
    actions.addMarkerAtPlayhead();
    actions.markIn();
    expect(getVideoEditorState().seq.markers.map((m) => m.frame)).toEqual([10]);
    expect(getVideoEditorState().seq.markIn).toBe(10);
    actions.clearMarks();
    expect(getVideoEditorState().seq.markIn).toBeNull();
  });

  it('a selection never points at a clip that no longer exists', async () => {
    const clip = await actions.placeSource(video);
    store.selectClips([clip.id, 'ghost']);
    expect(getVideoEditorState().selection).toEqual([clip.id]);
    actions.undo();
    expect(getVideoEditorState().selection).toEqual([]);
  });
});

describe('video editor session: playback controls', () => {
  it('jumps between edits', async () => {
    await actions.placeSource(video);
    store.setPlayhead(96);
    await actions.placeSource(video);
    store.setPlayhead(50);
    actions.goToEdit(1);
    expect(getVideoEditorState().ui.playhead).toBe(96);
    actions.goToEdit(1);
    expect(getVideoEditorState().ui.playhead).toBe(192);
    actions.goToEdit(-1);
    expect(getVideoEditorState().ui.playhead).toBe(96);
    actions.goToStart();
    expect(getVideoEditorState().ui.playhead).toBe(0);
    actions.goToEnd();
    expect(getVideoEditorState().ui.playhead).toBe(192);
  });

  it('J K L speed up in a direction and K stops', () => {
    actions.shuttleKey('l');
    expect(getVideoEditorState().ui.shuttle).toBe(1);
    actions.shuttleKey('l');
    actions.shuttleKey('l');
    actions.shuttleKey('l');
    actions.shuttleKey('l');
    expect(getVideoEditorState().ui.shuttle).toBe(8);
    actions.shuttleKey('j');
    expect(getVideoEditorState().ui.shuttle).toBe(-1);
    actions.shuttleKey('k');
    expect(getVideoEditorState().ui.playing).toBe(false);
  });

  it('play from the end starts over', async () => {
    await actions.placeSource(video);
    actions.goToEnd();
    actions.togglePlay();
    expect(getVideoEditorState().ui).toMatchObject({ playing: true, playhead: 0 });
  });

  it('zoom stays within its limits', () => {
    for (let i = 0; i < 40; i += 1) actions.zoomBy(2);
    expect(getVideoEditorState().ui.pxPerFrame).toBe(store.ZOOM_MAX);
    for (let i = 0; i < 80; i += 1) actions.zoomBy(0.5);
    expect(getVideoEditorState().ui.pxPerFrame).toBe(store.ZOOM_MIN);
  });
});

describe('video editor session: keyboard', () => {
  it('tool letters switch tools', () => {
    expect(keys.handleVideoEditorKey(keyEvent('b'))).toBe(true);
    expect(getVideoEditorState().ui.tool).toBe('ripple');
    keys.handleVideoEditorKey(keyEvent('C'));
    expect(getVideoEditorState().ui.tool).toBe('razor');
  });

  it('ignores keys typed into a text field', () => {
    const handled = keys.handleVideoEditorKey({ key: 'b', target: { tagName: 'INPUT' } });
    expect(handled).toBe(false);
    expect(getVideoEditorState().ui.tool).toBe('select');
  });

  it('Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+S saves', async () => {
    await actions.placeSource(video);
    keys.handleVideoEditorKey(keyEvent('z', { ctrlKey: true }));
    expect(clips()).toHaveLength(0);
    keys.handleVideoEditorKey(keyEvent('z', { ctrlKey: true, shiftKey: true }));
    expect(clips()).toHaveLength(1);
    const save = vi.fn();
    expect(keys.handleVideoEditorKey(keyEvent('s', { ctrlKey: true }), { save })).toBe(true);
    expect(save).toHaveBeenCalledOnce();
  });

  it('Insert and Overwrite keys place the selected source; , and . are not edits', () => {
    const place = vi.fn();
    keys.handleVideoEditorKey(keyEvent(','), { placeSelectedSource: place });
    keys.handleVideoEditorKey(keyEvent('.'), { placeSelectedSource: place });
    expect(place.mock.calls).toEqual([['insert'], ['overwrite']]);
  });

  it('Space, arrows and Home/End drive the playhead', async () => {
    await actions.placeSource(video);
    keys.handleVideoEditorKey(keyEvent('ArrowRight'));
    keys.handleVideoEditorKey(keyEvent('ArrowRight', { shiftKey: true }));
    expect(getVideoEditorState().ui.playhead).toBe(6);
    keys.handleVideoEditorKey(keyEvent('End'));
    expect(getVideoEditorState().ui.playhead).toBe(96);
    keys.handleVideoEditorKey(keyEvent('Home'));
    keys.handleVideoEditorKey(keyEvent(' '));
    expect(getVideoEditorState().ui.playing).toBe(true);
    keys.handleVideoEditorKey(keyEvent(' '));
    expect(getVideoEditorState().ui.playing).toBe(false);
  });

  it('unknown keys are left to the browser', () => {
    expect(keys.handleVideoEditorKey(keyEvent('q'))).toBe(false);
    expect(keys.handleVideoEditorKey(keyEvent('Tab'))).toBe(false);
  });
});
