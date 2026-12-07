import { beforeEach, describe, expect, it, vi } from 'vitest';

const files = vi.hoisted(() => ({ openSequence: vi.fn() }));
const actions = vi.hoisted(() => ({ placeSource: vi.fn() }));
vi.mock('../editor/videoEditor/sequenceFiles.js', () => files);
vi.mock('../editor/videoEditor/videoEditorActions.js', () => actions);

const { openAssetInVideoEditor, canOpenInVideoEditor } = await import('../editor/videoEditor/videoEditorLaunch.js');
const { videoAssetMenuItems, OPEN_IN_VIDEO_EDITOR_LABEL, EDIT_VIDEO_LABEL } = await import('../editor/assets/videoAssetActions.js');
const { getVideoEditorState } = await import('../editor/videoEditor/videoEditorStore.js');

const registry = { assets: [{ id: 'vid_a', kind: 'video', name: 'A', path: 'Videos/a.mp4' }] };

beforeEach(() => {
  files.openSequence.mockReset().mockResolvedValue(true);
  actions.placeSource.mockReset().mockResolvedValue({ id: 'clip_1' });
});

describe('Open in Video Editor: menu', () => {
  it('videos get Edit Video and Open in Video Editor, side by side', () => {
    const items = videoAssetMenuItems({ kind: 'video', id: 'vid_a' }, { openInEditor: vi.fn() });
    expect(items.map((i) => i.label)).toEqual([EDIT_VIDEO_LABEL, OPEN_IN_VIDEO_EDITOR_LABEL]);
  });

  it('timelines get only Open in Video Editor; other kinds get nothing', () => {
    expect(videoAssetMenuItems({ kind: 'timeline' }, { openInEditor: vi.fn() }).map((i) => i.label)).toEqual([OPEN_IN_VIDEO_EDITOR_LABEL]);
    expect(videoAssetMenuItems({ kind: 'texture' }, { openInEditor: vi.fn() })).toEqual([]);
    expect(videoAssetMenuItems({ type: 'audio' }, { openInEditor: vi.fn() })).toEqual([]);
  });

  it('without an opener the existing Edit Video item is unchanged', () => {
    expect(videoAssetMenuItems({ kind: 'video' }).map((i) => i.id)).toEqual(['edit-video']);
  });

  it('a failure to open shows a message instead of throwing', async () => {
    const notify = vi.fn();
    const [item] = videoAssetMenuItems({ kind: 'timeline' }, { notify, openInEditor: vi.fn().mockRejectedValue(new Error('boom')) });
    await item.onSelect();
    expect(notify).toHaveBeenCalledWith('boom', { dialog: true });
  });

  it('knows which assets it can take', () => {
    expect(canOpenInVideoEditor({ kind: 'video' })).toBe(true);
    expect(canOpenInVideoEditor({ type: 'timeline' })).toBe(true);
    expect(canOpenInVideoEditor({ kind: 'audio' })).toBe(false);
  });
});

describe('Open in Video Editor: launch', () => {
  it('opens a timeline, then switches workspace', async () => {
    const order = [];
    files.openSequence.mockImplementation(async () => { order.push('open'); return true; });
    const setWorkspace = vi.fn(async () => { order.push('switch'); });
    expect(await openAssetInVideoEditor({ kind: 'timeline', id: 'tl_1' }, { registry, setWorkspace })).toBe(true);
    expect(order).toEqual(['open', 'switch']);
    expect(files.openSequence).toHaveBeenCalledWith('tl_1');
  });

  it('stays where it is when the open is declined or fails', async () => {
    files.openSequence.mockResolvedValue(false);
    const setWorkspace = vi.fn();
    expect(await openAssetInVideoEditor({ kind: 'timeline', id: 'tl_1' }, { registry, setWorkspace })).toBe(false);
    expect(setWorkspace).not.toHaveBeenCalled();
  });

  it('puts a video on the timeline after switching', async () => {
    const setWorkspace = vi.fn().mockResolvedValue(undefined);
    expect(await openAssetInVideoEditor({ type: 'video', id: 'vid_a' }, { registry, setWorkspace })).toBe(true);
    expect(setWorkspace).toHaveBeenCalledWith('video');
    expect(actions.placeSource.mock.calls[0][0]).toMatchObject({ id: 'vid_a', path: 'Videos/a.mp4' });
  });

  it('a video missing from the registry is explained in the editor', async () => {
    const setWorkspace = vi.fn().mockResolvedValue(undefined);
    expect(await openAssetInVideoEditor({ kind: 'video', id: 'vid_gone' }, { registry, setWorkspace })).toBe(false);
    expect(getVideoEditorState().ui.message).toMatch(/not in the project registry/);
    expect(actions.placeSource).not.toHaveBeenCalled();
  });
});
