import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
  loadTimelineAsset: vi.fn(),
  saveTimelineToProject: vi.fn(),
  startTimelineRenderJob: vi.fn(),
  fetchTimelineRenderJob: vi.fn(),
  cancelTimelineRenderJob: vi.fn(),
}));
vi.mock('../io/videoToolsClient.js', () => client);

const files = await import('../editor/videoEditor/sequenceFiles.js');
const store = await import('../editor/videoEditor/videoEditorStore.js');
const { createClip, createSequence } = await import('../core/videoSequence.js');
const { addClip } = await import('../core/videoSequenceEdit.js');

const { sequenceDoc, getVideoEditorState } = store;

function loadClip() {
  sequenceDoc.apply('add', (s) => addClip(s, s.tracks[0].id, createClip({
    assetId: 'vid_a', startFrame: 0, inFrame: 0, outFrame: 90, sourceFrames: 300,
  })));
}

const tick = (ms) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(client).forEach((fn) => fn.mockReset());
  sequenceDoc.reset();
  store.resetVideoEditorUi();
  vi.stubGlobal('window', { confirm: vi.fn(() => true) });
});

describe('video editor files: save and open', () => {
  it('saving creates a timeline asset, remembers its id and clears the unsaved mark', async () => {
    loadClip();
    expect(getVideoEditorState().dirty).toBe(true);
    client.saveTimelineToProject.mockResolvedValue({ ok: true, asset: { id: 'tl_1', name: 'Sequence 1' } });
    const refresh = vi.fn();
    const asset = await files.saveSequence({ refreshRegistry: refresh });
    expect(asset.id).toBe('tl_1');
    expect(client.saveTimelineToProject).toHaveBeenCalledWith({ assetId: null, sequence: sequenceDoc.sequence });
    expect(getVideoEditorState()).toMatchObject({ dirty: false });
    expect(getVideoEditorState().ui.timelineAssetId).toBe('tl_1');
    expect(refresh).toHaveBeenCalled();
  });

  it('saving again updates the same asset', async () => {
    loadClip();
    client.saveTimelineToProject.mockResolvedValue({ ok: true, asset: { id: 'tl_1' } });
    await files.saveSequence();
    await files.saveSequence();
    expect(client.saveTimelineToProject.mock.calls[1][0].assetId).toBe('tl_1');
  });

  it('a failed save keeps the unsaved mark and says why', async () => {
    loadClip();
    client.saveTimelineToProject.mockRejectedValue(new Error('disk full'));
    expect(await files.saveSequence()).toBeNull();
    expect(getVideoEditorState().dirty).toBe(true);
    expect(getVideoEditorState().ui.message).toMatch(/disk full/);
  });

  it('opening loads the sequence, clears history and UI selection', async () => {
    const saved = createSequence({ name: 'Saved cut', videoTracks: 1, audioTracks: 1 });
    client.loadTimelineAsset.mockResolvedValue({ ok: true, asset: { id: 'tl_9' }, sequence: saved });
    expect(await files.openSequence('tl_9')).toBe(true);
    const st = getVideoEditorState();
    expect(st.seq.name).toBe('Saved cut');
    expect(st.ui.timelineAssetId).toBe('tl_9');
    expect(st.canUndo).toBe(false);
    expect(st.dirty).toBe(false);
  });

  it('opening asks before discarding unsaved changes and stops when declined', async () => {
    loadClip();
    window.confirm.mockReturnValue(false);
    expect(await files.openSequence('tl_9')).toBe(false);
    expect(client.loadTimelineAsset).not.toHaveBeenCalled();
    expect(getVideoEditorState().seq.tracks[0].clips).toHaveLength(1);
  });

  it('a timeline that cannot be loaded shows the reason and leaves the sequence alone', async () => {
    loadClip();
    client.loadTimelineAsset.mockRejectedValue(new Error('Timeline not found'));
    expect(await files.openSequence('tl_x', { force: true })).toBe(false);
    expect(getVideoEditorState().ui.message).toMatch(/not found/);
    expect(getVideoEditorState().seq.tracks[0].clips).toHaveLength(1);
  });

  it('New starts empty after confirming', () => {
    loadClip();
    expect(files.newSequence()).toBe(true);
    expect(getVideoEditorState().seq.tracks.every((t) => t.clips.length === 0)).toBe(true);
    expect(getVideoEditorState().ui.timelineAssetId).toBeNull();
  });
});

describe('video editor files: export', () => {
  const job = (over) => ({ id: 'render_1', state: 'running', progress: 0, durationSec: 3, ...over });

  it('refuses an empty sequence without calling the server', async () => {
    expect(await files.exportSequence()).toBe(false);
    expect(client.startTimelineRenderJob).not.toHaveBeenCalled();
    expect(getVideoEditorState().ui.message).toMatch(/Add a clip/);
  });

  it('polls until done, then refreshes the registry and reports the new video', async () => {
    loadClip();
    client.startTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    client.fetchTimelineRenderJob
      .mockResolvedValueOnce({ ok: true, job: job({ progress: 0.4 }) })
      .mockResolvedValueOnce({ ok: true, job: job({ state: 'done', progress: 1, asset: { name: 'Sequence 1 (render)' } }) });
    const refresh = vi.fn();
    expect(await files.exportSequence({ refreshRegistry: refresh })).toBe(true);
    expect(getVideoEditorState().ui.renderJob.state).toBe('running');
    await tick(800);
    expect(getVideoEditorState().ui.renderJob.progress).toBe(0.4);
    await tick(800);
    expect(getVideoEditorState().ui.renderJob.state).toBe('done');
    expect(refresh).toHaveBeenCalledOnce();
    expect(getVideoEditorState().ui.message).toMatch(/Sequence 1 \(render\)/);
    await tick(5000);
    expect(client.fetchTimelineRenderJob).toHaveBeenCalledTimes(2);
  });

  it('a failed render shows the ffmpeg message', async () => {
    loadClip();
    client.startTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    client.fetchTimelineRenderJob.mockResolvedValue({ ok: true, job: job({ state: 'error', error: 'Invalid filtergraph' }) });
    await files.exportSequence();
    await tick(800);
    expect(getVideoEditorState().ui.message).toMatch(/Invalid filtergraph/);
  });

  it('a missing ffmpeg is explained, not shown as a crash', async () => {
    loadClip();
    client.startTimelineRenderJob.mockRejectedValue(Object.assign(new Error('ffmpeg not found'), { code: 'FFMPEG_MISSING' }));
    expect(await files.exportSequence()).toBe(false);
    expect(getVideoEditorState().ui.message).toMatch(/needs ffmpeg/);
    expect(getVideoEditorState().ui.renderJob).toBeNull();
  });

  it('does not start a second export while one runs, and Cancel asks the server to stop', async () => {
    loadClip();
    client.startTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    client.fetchTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    await files.exportSequence();
    expect(await files.exportSequence()).toBe(false);
    expect(client.startTimelineRenderJob).toHaveBeenCalledOnce();
    client.cancelTimelineRenderJob.mockResolvedValue({ ok: true, job: job({ state: 'cancelled' }) });
    await files.cancelExport();
    expect(client.cancelTimelineRenderJob).toHaveBeenCalledWith('render_1');
    expect(getVideoEditorState().ui.renderJob.state).toBe('cancelled');
    files.dismissExport();
    expect(getVideoEditorState().ui.renderJob).toBeNull();
  });

  it('losing contact with the server stops the polling', async () => {
    loadClip();
    client.startTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    client.fetchTimelineRenderJob.mockRejectedValue(new Error('network down'));
    await files.exportSequence();
    await tick(800);
    expect(getVideoEditorState().ui.message).toMatch(/network down/);
    await tick(5000);
    expect(client.fetchTimelineRenderJob).toHaveBeenCalledTimes(1);
  });

  it('a running export survives New and Open', async () => {
    loadClip();
    client.startTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    client.fetchTimelineRenderJob.mockResolvedValue({ ok: true, job: job() });
    await files.exportSequence();
    files.newSequence();
    expect(getVideoEditorState().ui.renderJob?.id).toBe('render_1');
  });
});
