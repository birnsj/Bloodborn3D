/**
 * Image Editor "Send to Generation" / "Send to Meshy": the edited picture is staged in the other
 * workspace and nothing is estimated, generated or spent.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const meshyUpload = vi.fn(async () => ({ relativePath: 'staging/ref.png', previewUrl: '/p/ref.png' }));
const meshyApplySeed = vi.fn();
const meshyApplyPreset = vi.fn();
const meshySetFormValue = vi.fn();
const meshyConnect = vi.fn(async () => ({}));
const openArtUpload = vi.fn(async () => ({
  stagingId: 'ref_1', fileName: 'ref_1.png', absolutePath: 'D:/stage/ref_1.png',
}));
const openArtApplySeed = vi.fn(async () => ({}));
const openArtSetMode = vi.fn(async () => {});
const openArtState = { models: [{ id: 'm' }], mode: 'text2image', prompt: 'keep this prompt' };

vi.mock('../io/meshyClient.js', () => ({ uploadMeshyReference: (...a) => meshyUpload(...a) }));
vi.mock('../editor/meshy/meshyUiStore.js', () => ({
  meshyApplySeed: (...a) => meshyApplySeed(...a),
  meshyApplyPreset: (...a) => meshyApplyPreset(...a),
  meshySetFormValue: (...a) => meshySetFormValue(...a),
  meshyConnect: (...a) => meshyConnect(...a),
}));
vi.mock('../io/openArtClient.js', () => ({
  uploadOpenArtReference: (...a) => openArtUpload(...a),
  openArtStagingPreviewUrl: () => '/staging.png',
}));
vi.mock('../editor/openart/openArtUiStore.js', () => ({
  getOpenArtUiState: () => openArtState,
  openArtApplySeed: (...a) => openArtApplySeed(...a),
  openArtConnect: vi.fn(async () => ({})),
  openArtSetEditedStaging: vi.fn(),
  openArtSetLocalBusy: vi.fn(),
  openArtSetMode: (...a) => openArtSetMode(...a),
}));

import { __testResetAiAssetsUi, getAiAssetsUiState } from '../editor/aiAssets/aiAssetsUiStore.js';
import { sendPictureFileToMeshy } from '../editor/projectArt/generationHandoff.js';
import { openArtSendPictureAsReference } from '../editor/openart/openArtImageEdit.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');
const picture = () => new File([new Uint8Array([1, 2, 3])], 'edited.png', { type: 'image/png' });

beforeEach(() => {
  vi.clearAllMocks();
  __testResetAiAssetsUi();
  openArtState.models = [{ id: 'm' }];
  openArtState.mode = 'text2image';
  openArtState.prompt = 'keep this prompt';
});

describe('Image Editor: Send to Meshy', () => {
  it('uploads the picture, seeds Meshy with a Prop preset and opens Meshy', async () => {
    const res = await sendPictureFileToMeshy({ file: picture(), title: 'Wall (edited)' });
    expect(res.ok).toBe(true);
    expect(meshyUpload).toHaveBeenCalledTimes(1);
    const seed = meshyApplySeed.mock.calls[0][0];
    expect(seed.reference).toMatchObject({
      stagingPath: 'staging/ref.png', title: 'Wall (edited)', source: 'image-editor',
    });
    expect(getAiAssetsUiState().selectedProviderId).toBe('meshy');
    expect(getAiAssetsUiState().section).toBe('generation');
    expect(meshySetFormValue).not.toHaveBeenCalled();
  });

  it('fills the Meshy texture prompt when Image Works hands one over', async () => {
    await sendPictureFileToMeshy({ file: picture(), title: 'Wall (edited)', promptText: 'ashlar wall' });
    expect(meshySetFormValue).toHaveBeenCalledWith('texture_prompt', 'ashlar wall');
  });

  it('a picture from a Characters folder gets the Character preset', async () => {
    const res = await sendPictureFileToMeshy({ file: picture(), folderPath: 'Characters/Hero' });
    expect(res.message).toMatch(/Character/);
  });

  it('a failed upload leaves the user where they were', async () => {
    meshyUpload.mockRejectedValueOnce(new Error('upload failed'));
    const before = getAiAssetsUiState().selectedProviderId;
    await expect(sendPictureFileToMeshy({ file: picture() })).rejects.toThrow('upload failed');
    expect(getAiAssetsUiState().selectedProviderId).toBe(before);
    expect(meshyApplySeed).not.toHaveBeenCalled();
  });

  it('refuses without a picture', async () => {
    await expect(sendPictureFileToMeshy({})).rejects.toMatchObject({ code: 'NO_ITEM' });
  });
});

describe('Image Editor: Send to Generation', () => {
  it('stages the picture as the Image to image reference, keeps the prompt, opens OpenArt', async () => {
    await openArtSendPictureAsReference(picture());
    expect(openArtUpload).toHaveBeenCalledTimes(1);
    expect(openArtSetMode).toHaveBeenCalledWith('image2image');
    expect(openArtApplySeed).toHaveBeenCalledWith({
      prompt: 'keep this prompt',
      referenceFileName: 'ref_1.png',
      referenceStagingPath: 'D:/stage/ref_1.png',
      referenceStagingId: 'ref_1',
    });
    expect(getAiAssetsUiState().selectedProviderId).toBe('openart');
  });

  it('uses the Image Works prompt when one is handed over', async () => {
    await openArtSendPictureAsReference(picture(), 'mossy stone wall');
    expect(openArtApplySeed).toHaveBeenCalledWith({
      prompt: 'mossy stone wall',
      referenceFileName: 'ref_1.png',
      referenceStagingPath: 'D:/stage/ref_1.png',
      referenceStagingId: 'ref_1',
    });
  });

  it('Send to wiring uses the region handoff when a crop is active', () => {
    const send = read('editor/imageEdit/useImageSend.js');
    expect(send).toContain('recipe?.crop');
    expect(send).toContain('sendEditedPictureRegionToGeneration');
    expect(read('editor/projectArt/generationHandoff.js')).toContain(
      'export async function sendEditedPictureRegionToGeneration',
    );
  });

  it('leaves the mode alone when it is already Image to image', async () => {
    openArtState.mode = 'image2image';
    await openArtSendPictureAsReference(picture());
    expect(openArtSetMode).not.toHaveBeenCalled();
  });

  it('asks to connect when OpenArt has no models, and does not switch workspace', async () => {
    openArtState.models = [];
    const before = getAiAssetsUiState().selectedProviderId;
    await expect(openArtSendPictureAsReference(picture())).rejects.toThrow(/Connect to OpenArt/);
    expect(getAiAssetsUiState().selectedProviderId).toBe(before);
    expect(openArtUpload).not.toHaveBeenCalled();
  });
});

describe('Image Editor: Send to wiring', () => {
  it('never estimates or generates, and never submits', () => {
    const files = [
      read('editor/imageEdit/useImageSend.js'),
      read('editor/imageEdit/ImageEditSendSection.jsx'),
    ].join('\n');
    expect(files).not.toMatch(/Estimate\(|Generate\(|confirmSpend|openArtGenerate|meshyGenerate/);
  });

  it('the panel shows the section, counts a send as busy, and closes the window when it is sent', () => {
    const panel = read('editor/imageEdit/ImageEditPanel.jsx');
    expect(panel).toContain('<ImageEditSendSection');
    expect(panel).toMatch(/useImageSend\(/);
    expect(panel).toMatch(/promptText: workingPrompt/);
    expect(panel).toMatch(/getPictureFile=\{getPictureFile\}/);
    expect(panel).toMatch(/Boolean\(send\.pending\)/);
    expect(panel).toMatch(/onSent: \(text\) => \{\s*closeImageEdit\(\);/);
  });

  it('has the buttons and their help (control-level only, none on the section wrapper)', () => {
    const section = read('editor/imageEdit/ImageEditSendSection.jsx');
    for (const id of ['imageEdit.sendGeneration', 'imageEdit.sendMeshy', 'imageEdit.sendSkyWorks']) {
      expect(HELP_CONTENT[id]).toBeTruthy();
      expect(section).toContain(`'${id}'`);
    }
    expect(section).toContain('Send to OpenArt');
    expect(section).toContain('Send to Meshy');
    expect(section).toContain('Send to Sky Works');
    expect(section).not.toMatch(/<section[^>]*helpProps/);
  });
});
