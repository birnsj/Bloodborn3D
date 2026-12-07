/**
 * Send a project video to the AI Assets edit tools, plus the video icon and right-click item.
 * Mocked API and fake ffmpeg: no credits, no ffmpeg needed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyVideoEdit,
  probeStagingVideo,
  stageVideoAsset,
} from '../dev/video/videoEditSession.js';
import {
  getOpenArtUiState,
  openArtImportVideo,
  openArtResetSession,
  openArtShowStagedVideo,
  __testSetOpenArtUiState,
} from '../editor/openart/openArtUiStore.js';
import { sendVideoAssetToEdit } from '../editor/openart/openArtEditVideoAsset.js';
import { EDIT_VIDEO_LABEL, videoAssetMenuItems } from '../editor/assets/videoAssetActions.js';
import { __testResetAiAssetsUi, getAiAssetsUiState } from '../editor/aiAssets/aiAssetsUiStore.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(HERE, rel), 'utf8');

describe('video asset: staging a copy for the edit tools', () => {
  let dir;
  let source;
  const SOURCE_BYTES = 'project-video-bytes';

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-video-asset-'));
    source = path.join(dir, 'clip.mp4');
    fs.writeFileSync(source, SOURCE_BYTES);
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('copies the clip into staging with video meta and records the source asset', async () => {
    const root = path.join(dir, 'staging');
    const { staging } = await stageVideoAsset({
      assetPath: source, assetId: 'vid_abc', assetName: 'Courtyard', stagingRoot: root,
    });
    expect(staging.stagingId).toMatch(/^stg_[a-f0-9]{12}$/);
    expect(staging).toMatchObject({
      media: 'video', sourceAssetId: 'vid_abc', sourceAssetName: 'Courtyard', modelId: null,
    });
    expect(fs.readFileSync(path.join(root, staging.fileName), 'utf8')).toBe(SOURCE_BYTES);
    expect(JSON.parse(fs.readFileSync(path.join(root, `${staging.stagingId}.json`), 'utf8')).fileName)
      .toBe(staging.fileName);
  });

  it('never touches the project asset: edits land on the staged copy', async () => {
    const root = path.join(dir, 'staging');
    const { staging } = await stageVideoAsset({ assetPath: source, stagingRoot: root });
    const probe = async () => ({ durationSec: 4, width: 1280, height: 720, fps: 24, hasAudio: true });
    const run = async (argv) => fs.writeFileSync(argv.at(-1), 'edited');

    const probed = await probeStagingVideo({ stagingId: staging.stagingId, stagingRoot: root, probe });
    expect(probed.edited).toBe(false);

    const res = await applyVideoEdit({
      stagingId: staging.stagingId, op: 'mute', stagingRoot: root, run, probe,
    });
    expect(res.staging.fileName).toBe(`${staging.stagingId}.e1.mp4`);
    expect(fs.readFileSync(source, 'utf8')).toBe(SOURCE_BYTES);
  });

  it('refuses a file that is not a video', async () => {
    const wav = path.join(dir, 'sound.wav');
    fs.writeFileSync(wav, 'x');
    await expect(stageVideoAsset({ assetPath: wav, stagingRoot: path.join(dir, 's') }))
      .rejects.toMatchObject({ code: 'INVALID_VIDEO' });
  });
});

describe('video asset: right-click item', () => {
  it('is offered for videos only', () => {
    expect(videoAssetMenuItems({ id: 'v1', kind: 'video' }).map((i) => i.label)).toEqual([EDIT_VIDEO_LABEL]);
    expect(videoAssetMenuItems({ id: 'v1', type: 'video' })).toHaveLength(1);
    expect(videoAssetMenuItems({ id: 't1', kind: 'texture' })).toEqual([]);
    expect(videoAssetMenuItems(null)).toEqual([]);
  });

  it('sends the asset, and reports a failure instead of throwing', async () => {
    const asset = { id: 'vid_1', kind: 'video' };
    const send = vi.fn().mockResolvedValue({});
    await videoAssetMenuItems(asset, { send })[0].onSelect();
    expect(send).toHaveBeenCalledWith(asset);

    const notify = vi.fn();
    const failing = vi.fn().mockRejectedValue(new Error('Asset file is missing on disk'));
    await videoAssetMenuItems(asset, { send: failing, notify })[0].onSelect();
    expect(notify).toHaveBeenCalledWith('Asset file is missing on disk', { dialog: true });
  });

  it('is wired into the Asset Viewer menu and the dev API', () => {
    expect(read('../editor/layout/AssetViewer.jsx')).toMatch(/\.\.\.videoAssetMenuItems\(asset, \{ notify, openInEditor: openInVideoEditor \}\)/);
    const api = read('../../vite-plugins/videoToolsApi.js');
    expect(api).toMatch(/action === 'stage-asset'/);
    expect(api).toMatch(/resolveAsset\(body\?\.assetId, 'video'\)/);
  });
});

describe('video asset: video icon', () => {
  it('video tiles use their own icon, not the transport Play glyph', () => {
    const thumb = read('../editor/assets/AssetThumbnail.jsx');
    expect(thumb).toMatch(/IconVideo/);
    expect(thumb).not.toMatch(/IconPlay/);
    expect(read('../ui/icons.jsx')).toMatch(/export function IconVideo/);
    expect(read('../styles/editor.css')).toMatch(/\.bb-asset-thumb--video/);
  });
});

describe('video asset: showing the staged clip in AI Assets', () => {
  const fetchMock = vi.fn();
  const STAGING = {
    stagingId: 'stg_0123456789ab', media: 'video', fileName: 'stg_0123456789ab.mp4',
    sourceAssetId: 'vid_1', sourceAssetName: 'Courtyard',
  };

  beforeEach(() => {
    openArtResetSession();
    __testResetAiAssetsUi();
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });
  afterEach(() => {
    openArtResetSession();
    __testResetAiAssetsUi();
  });

  it('switches an image Mode to a video Mode and shows the clip', () => {
    __testSetOpenArtUiState({ mode: 'text2image' });
    openArtShowStagedVideo(STAGING);
    const s = getOpenArtUiState();
    expect(s.mode).toBe('text2video');
    expect(s.staging.stagingId).toBe(STAGING.stagingId);
    expect(s.previewUrl).toContain('action=staging-file');
    expect(s.previewUrl).toContain(STAGING.stagingId);
  });

  it('keeps a video Mode the user already chose', () => {
    __testSetOpenArtUiState({ mode: 'image2video' });
    openArtShowStagedVideo(STAGING);
    expect(getOpenArtUiState().mode).toBe('image2video');
  });

  it('stages the asset, opens OpenArt in AI Assets and shows it even when OpenArt is signed out', async () => {
    fetchMock.mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/videotools') && u.includes('action=stage-asset')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, staging: STAGING }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: false, error: 'not signed in', code: 'AUTH_FAILED' }) };
    });
    await sendVideoAssetToEdit({ id: 'vid_1', kind: 'video' });
    expect(getOpenArtUiState().staging?.stagingId).toBe(STAGING.stagingId);
    expect(getOpenArtUiState().mode).toBe('text2video');
    expect(getAiAssetsUiState().selectedProviderId).toBe('openart');
    const staged = fetchMock.mock.calls.find(([u]) => String(u).includes('stage-asset'));
    expect(JSON.parse(staged[1].body)).toEqual({ assetId: 'vid_1' });
  });

  it('importing an edited clip is a new asset named after the source', async () => {
    openArtShowStagedVideo(STAGING);
    fetchMock.mockImplementation(async () => ({
      ok: true, status: 200, json: async () => ({ ok: true, asset: { id: 'vid_2' } }),
    }));
    await openArtImportVideo();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ stagingId: STAGING.stagingId, videoName: 'Courtyard (edited)' });
  });
});
