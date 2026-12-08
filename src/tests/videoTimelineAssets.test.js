import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { VideoEditError } from '../providers/video/ffmpegArgs.js';

// The render job is exercised without a real ffmpeg: the runner is replaced by fakes.
const runner = vi.hoisted(() => ({
  probeFile: vi.fn(),
  runFfmpegWithProgress: vi.fn(),
}));
vi.mock('../dev/video/ffmpegRunner.js', () => runner);

const { ASSET_KINDS, folderForKind } = await import('../assets/AssetRegistry.js');
const { CANONICAL_KIND_ROOTS } = await import('../assets/assetDiskLayout.js');
const { toCatalogAsset } = await import('../assets/assetCatalog.js');
const { createClip, createSequence } = await import('../core/videoSequence.js');
const { addClip } = await import('../core/videoSequenceEdit.js');
const api = await import('../../vite-plugins/assetFileApi.js');
const timelines = await import('../../vite-plugins/timelineAssets.js');
const render = await import('../../vite-plugins/timelineRender.js');

function sequenceWith(assetId, name = 'Cut 1') {
  let seq = createSequence({ name, videoTracks: 1, audioTracks: 1 });
  seq = addClip(seq, seq.tracks[0].id, createClip({ assetId, startFrame: 0, inFrame: 0, outFrame: 90, sourceFrames: 300 }));
  return seq;
}

const exists = (p) => fs.access(p).then(() => true, () => false);

async function waitForJob(id, { timeout = 3000 } = {}) {
  const start = Date.now();
  for (;;) {
    const job = render.getTimelineRender(id);
    if (job.state !== 'running') return job;
    if (Date.now() - start > timeout) throw new Error('job did not finish');
    await new Promise((r) => { setTimeout(r, 5); });
  }
}

describe('timeline assets: kind plumbing', () => {
  it('is a registry kind that lives in Timelines/', () => {
    expect(ASSET_KINDS.timeline).toBe('timeline');
    expect(folderForKind('timeline')).toBe('Project Content/Timelines');
    expect(CANONICAL_KIND_ROOTS.timelines).toBe('Timelines');
  });

  it('shows in the Content Browser with a clip count', () => {
    const entry = {
      id: 'tl_1', kind: 'timeline', name: 'Cut', folder: 'Timelines', path: 'Timelines/tl_1.json', meta: { clipCount: 3 },
    };
    const card = toCatalogAsset(entry, null, { registry: { assets: [entry], folders: [] } });
    expect(card.preview).toMatchObject({ kind: 'icon', icon: 'timeline', note: 'Timeline · 3 clips' });
  });
});

describe('timeline assets: saving and loading', () => {
  let dir;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-timeline-'));
    api.__testSetAssetRoots(dir);
  });

  afterEach(async () => {
    api.__testResetAssetRoots();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('saves a new sequence as JSON in Timelines/ and registers it', async () => {
    const seq = sequenceWith('vid_a');
    const { asset } = await timelines.saveTimelineAsset({ sequence: seq });
    expect(asset).toMatchObject({ kind: 'timeline', name: 'Cut 1', folder: 'Timelines' });
    expect(asset.id).toMatch(/^tl_[0-9a-f]{12}$/);
    expect(asset.meta).toMatchObject({ fps: 30, clipCount: 1, trackCount: 2, durationFrames: 90 });
    const onDisk = JSON.parse(await fs.readFile(path.join(dir, asset.path), 'utf8'));
    expect(onDisk.schemaVersion).toBe(1);
    expect(onDisk.tracks[0].clips[0].assetId).toBe('vid_a');
    const registry = await api.readRegistry();
    expect(registry.assets.find((a) => a.id === asset.id)).toBeTruthy();
    expect(registry.folders).toContain('Timelines');
  });

  it('saving again with the id overwrites the same file instead of creating another', async () => {
    const first = await timelines.saveTimelineAsset({ sequence: sequenceWith('vid_a') });
    const renamed = { ...sequenceWith('vid_a', 'Cut 2') };
    const second = await timelines.saveTimelineAsset({ id: first.asset.id, sequence: renamed });
    expect(second.asset.id).toBe(first.asset.id);
    expect(second.asset.name).toBe('Cut 2');
    const registry = await api.readRegistry();
    expect(registry.assets.filter((a) => a.kind === 'timeline')).toHaveLength(1);
  });

  it('reads a saved sequence back unchanged', async () => {
    const seq = sequenceWith('vid_a');
    const { asset } = await timelines.saveTimelineAsset({ sequence: seq });
    const loaded = await timelines.readTimelineAsset(asset.id);
    expect(loaded.sequence).toEqual(seq);
    expect(loaded.asset.id).toBe(asset.id);
  });

  it('refuses a sequence that breaks the rules, and writes nothing', async () => {
    const seq = sequenceWith('vid_a');
    const bad = { ...seq, tracks: seq.tracks.map((t, i) => (i === 0
      ? { ...t, clips: [...t.clips, { ...t.clips[0], id: 'clip_dup', startFrame: 10 }] }
      : t)) };
    await expect(timelines.saveTimelineAsset({ sequence: bad })).rejects.toMatchObject({ code: 'INVALID_SEQUENCE' });
    await expect(timelines.saveTimelineAsset({ sequence: { nope: true } })).rejects.toMatchObject({ code: 'INVALID_SEQUENCE' });
    expect((await api.readRegistry()).assets.filter((a) => a.kind === 'timeline')).toHaveLength(0);
  });

  it('reports a missing timeline or file', async () => {
    await expect(timelines.readTimelineAsset('tl_nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(timelines.saveTimelineAsset({ id: 'tl_nope', sequence: sequenceWith('vid_a') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const { asset } = await timelines.saveTimelineAsset({ sequence: sequenceWith('vid_a') });
    await fs.unlink(path.join(dir, asset.path));
    await expect(timelines.readTimelineAsset(asset.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('a corrupted file is reported, not trusted', async () => {
    const { asset } = await timelines.saveTimelineAsset({ sequence: sequenceWith('vid_a') });
    await fs.writeFile(path.join(dir, asset.path), JSON.stringify({ schemaVersion: 99 }));
    await expect(timelines.readTimelineAsset(asset.id)).rejects.toMatchObject({ code: 'INVALID_SEQUENCE' });
  });
});

describe('timeline render job', () => {
  let dir;
  let videoId;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-render-'));
    api.__testSetAssetRoots(dir);
    const { asset } = await api.importVideoBuffer(Buffer.from('source-bytes'), { originalName: 'src.mp4', name: 'Source' });
    videoId = asset.id;
    runner.probeFile.mockReset().mockResolvedValue({ hasAudio: true, durationSec: 10 });
    runner.runFfmpegWithProgress.mockReset().mockImplementation(async (argv, { onProgress }) => {
      onProgress(1.5);
      await fs.writeFile(argv.at(-1), Buffer.from('rendered-mp4'));
    });
  });

  afterEach(async () => {
    api.__testResetAssetRoots();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('renders, imports the mp4 as a new Videos/ asset and removes the temp file', async () => {
    const started = await render.startTimelineRender({ sequence: sequenceWith(videoId, 'My Cut') });
    expect(started.state).toBe('running');
    const done = await waitForJob(started.id);
    expect(done).toMatchObject({ state: 'done', progress: 1 });
    expect(done.asset).toMatchObject({ kind: 'video', name: 'My Cut (render)', folder: 'Videos' });
    expect(done.asset.meta).toMatchObject({ source: 'timeline', durationSec: 3, width: 1920, height: 1080 });
    expect(await fs.readFile(path.join(dir, done.asset.path), 'utf8')).toBe('rendered-mp4');
    const [argv] = runner.runFfmpegWithProgress.mock.calls[0];
    expect(await exists(argv.at(-1))).toBe(false);
  });

  it('reports progress as a fraction of the sequence length', async () => {
    let release;
    runner.runFfmpegWithProgress.mockImplementation(async (argv, { onProgress }) => {
      onProgress(1.5);
      await new Promise((r) => { release = r; });
      await fs.writeFile(argv.at(-1), Buffer.from('x'));
    });
    const started = await render.startTimelineRender({ sequence: sequenceWith(videoId) });
    expect(render.getTimelineRender(started.id).progress).toBeCloseTo(0.5, 5);
    release();
    await waitForJob(started.id);
  });

  it('only one render runs at a time', async () => {
    let release;
    runner.runFfmpegWithProgress.mockImplementation(async (argv) => {
      await new Promise((r) => { release = r; });
      await fs.writeFile(argv.at(-1), Buffer.from('x'));
    });
    const first = await render.startTimelineRender({ sequence: sequenceWith(videoId) });
    await expect(render.startTimelineRender({ sequence: sequenceWith(videoId) })).rejects.toMatchObject({ code: 'RENDER_BUSY' });
    release();
    await waitForJob(first.id);
  });

  it('cancel stops the job and imports nothing', async () => {
    runner.runFfmpegWithProgress.mockImplementation((argv, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new VideoEditError('CANCELLED', 'Render cancelled')));
    }));
    const started = await render.startTimelineRender({ sequence: sequenceWith(videoId) });
    render.cancelTimelineRender(started.id);
    const done = await waitForJob(started.id);
    expect(done.state).toBe('cancelled');
    expect((await api.readRegistry()).assets.filter((a) => a.kind === 'video')).toHaveLength(1);
  });

  it('an ffmpeg failure becomes an error with its message', async () => {
    runner.runFfmpegWithProgress.mockRejectedValue(new VideoEditError('FFMPEG_FAILED', 'Invalid filtergraph'));
    const started = await render.startTimelineRender({ sequence: sequenceWith(videoId) });
    const done = await waitForJob(started.id);
    expect(done).toMatchObject({ state: 'error', code: 'FFMPEG_FAILED', error: 'Invalid filtergraph' });
  });

  it('refuses before starting when a clip uses a deleted asset or the sequence is empty', async () => {
    await expect(render.startTimelineRender({ sequence: sequenceWith('vid_gone') })).rejects.toMatchObject({ code: 'INVALID_ASSET' });
    await expect(render.startTimelineRender({ sequence: createSequence() })).rejects.toMatchObject({ code: 'INVALID_PARAMS' });
    await expect(render.startTimelineRender({ sequence: { nope: 1 } })).rejects.toMatchObject({ code: 'INVALID_SEQUENCE' });
    expect(runner.runFfmpegWithProgress).not.toHaveBeenCalled();
  });

  it('refuses before starting when ffmpeg is not installed', async () => {
    runner.probeFile.mockRejectedValue(new VideoEditError('FFMPEG_MISSING', 'ffmpeg not found'));
    await expect(render.startTimelineRender({ sequence: sequenceWith(videoId) })).rejects.toMatchObject({ code: 'FFMPEG_MISSING' });
  });

  it('knows nothing about an unknown job', () => {
    expect(() => render.getTimelineRender('render_nope')).toThrow(/not found/i);
  });
});
