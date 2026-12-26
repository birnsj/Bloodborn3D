/**
 * Image edits on the OpenArt result (rotate, flip, crop, resize, adjust).
 * The edits are free and local: the editor draws them on a canvas and `/api/imagetools` stores the
 * finished picture as the staged result. Upscaling (free local and paid OpenArt) lives in the Edit
 * Image window; its paid half, `openArtSendPictureForUpscale`, only fills in the controls and opens
 * the OpenArt workspace; it never submits.
 * Same shape as `openArtVideoEdit.js`, so images and video behave alike.
 */
import { flattenFormProperties } from '../../providers/openart/openArtFormSchema.js';
import { selectAiProvider } from '../aiAssets/aiAssetsUiStore.js';
import { openArtStagingPreviewUrl, uploadOpenArtReference } from '../../io/openArtClient.js';
import { applyImageEdit, revertImageEdits } from '../../io/imageToolsClient.js';
import { MATCH_PICTURE, RERENDER_PROMPT, rerenderFormValues } from './openArtRerender.js';
import {
  editedFileName,
  mimeFromFileName,
  outputMimeFor,
  stripEditRecipe,
} from '../imageEdit/imageEditRecipe.js';
import {
  canvasToFile,
  loadImage,
  orientImage,
  renderFromOriented,
} from '../imageEdit/imageEditRender.js';
import {
  getOpenArtUiState,
  openArtApplySeed,
  openArtConnect,
  openArtSetEditedStaging,
  openArtSetLocalBusy,
  openArtSetMode,
} from './openArtUiStore.js';

function requireStaging() {
  const staging = getOpenArtUiState().staging;
  if (!staging?.stagingId) throw new Error('No staged image to edit');
  return staging;
}

async function withLocalBusy(fn) {
  openArtSetLocalBusy(true);
  try {
    return await fn();
  } finally {
    openArtSetLocalBusy(false);
  }
}

/** The picture as it is staged right now (a fresh URL, so an earlier edit is never served from cache). */
function currentPictureUrl(stagingId) {
  return openArtStagingPreviewUrl(stagingId, `edit-${Date.now()}`);
}

function outputFor(staging) {
  const mime = outputMimeFor(mimeFromFileName(staging.fileName));
  return { mime, fileName: editedFileName(staging.fileName, mime) };
}

/** op: rotate-left | rotate-right | flip-horizontal | flip-vertical | crop | resize | adjust. */
export function openArtApplyImageEdit(op, params = {}) {
  const staging = requireStaging();
  return withLocalBusy(async () => {
    const img = await loadImage(currentPictureUrl(staging.stagingId));
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const planned = stripEditRecipe(op, params, { width, height });
    const canvas = renderFromOriented(orientImage(img, planned.recipe), planned.recipe);
    const out = outputFor(staging);
    const file = await canvasToFile(canvas, out.mime, out.fileName);
    const result = await applyImageEdit({
      stagingId: staging.stagingId, op, params: planned.params, file,
    });
    openArtSetEditedStaging(result.staging);
    return result;
  });
}

/**
 * An edit made in the Edit Image window: `file` is the finished picture.
 * `stagingId` is the result the window was opened on; if a newer result replaced it, refuse
 * rather than overwrite a different picture.
 */
export function openArtApplyImageFile(file, { stagingId = null } = {}) {
  const staging = requireStaging();
  if (stagingId && stagingId !== staging.stagingId) {
    return Promise.reject(new Error('The result changed since this window opened. Close it and edit again.'));
  }
  return withLocalBusy(async () => {
    const result = await applyImageEdit({
      stagingId: staging.stagingId, op: 'dialog', params: {}, file,
    });
    openArtSetEditedStaging(result.staging);
    return result;
  });
}

/**
 * Set up (never submit) a paid OpenArt re-render of `file` (the picture from the Edit Image window)
 * at `target` (2K / 4K / 8K) and `aspect` ("w:h", or MATCH_PICTURE): Mode Image to image, the
 * picture as the reference, the "reproduce exactly" prompt, the size and shape. Spending still
 * needs Estimate and Generate…. Returns `notes` for the user.
 */
export function openArtPrepareRerender(file, target, aspect = MATCH_PICTURE) {
  return withLocalBusy(async () => {
    if (!getOpenArtUiState().models.length) throw new Error('Connect to OpenArt first (Generation Settings).');
    const blobUrl = URL.createObjectURL(file);
    let img;
    try {
      img = await loadImage(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
    const ref = await uploadOpenArtReference(file);
    if (getOpenArtUiState().mode !== 'image2image') await openArtSetMode('image2image');
    const props = flattenFormProperties(getOpenArtUiState().form?.jsonSchema);
    const { values, notes } = rerenderFormValues(props, {
      target, aspect, width: img.naturalWidth, height: img.naturalHeight,
    });
    await openArtApplySeed({
      prompt: RERENDER_PROMPT,
      formValues: values,
      referenceFileName: ref.fileName,
      referenceStagingPath: ref.absolutePath,
      referenceStagingId: ref.stagingId,
    });
    return { values, notes };
  });
}

/**
 * The Edit Image window's "Upscale with OpenArt (paid)": connect (free), set up the re-render with
 * `file` as the reference, then open the OpenArt workspace. Never submits and never estimates; the
 * user still presses Estimate, then Generate… (the existing spend gate).
 */
export async function openArtSendPictureForUpscale(file, target, aspect = MATCH_PICTURE) {
  await openArtConnect().catch(() => {});
  const result = await openArtPrepareRerender(file, target, aspect);
  selectAiProvider('openart');
  return result;
}

/**
 * The Edit Image window's "Send to OpenArt": connect (free), stage `file` as the reference of an
 * Image to image run (the prompt already in Generation Settings is kept), then open the OpenArt
 * workspace. Never estimates or submits; the user still presses Estimate, then Generate….
 */
export async function openArtSendPictureAsReference(file, promptText = '') {
  await openArtConnect().catch(() => {});
  let seeded = null;
  await withLocalBusy(async () => {
    if (!getOpenArtUiState().models.length) throw new Error('Connect to OpenArt first (Generation Settings).');
    const ref = await uploadOpenArtReference(file);
    if (getOpenArtUiState().mode !== 'image2image') await openArtSetMode('image2image');
    const handed = String(promptText || '').trim();
    seeded = {
      prompt: handed || getOpenArtUiState().prompt || '',
      referenceFileName: ref.fileName,
      referenceStagingPath: ref.absolutePath,
      referenceStagingId: ref.stagingId,
    };
    await openArtApplySeed(seeded);
  });
  selectAiProvider('openart');
  // Re-assert after AI Assets mount so a remount connect cannot hide the reference.
  if (seeded?.referenceStagingPath) {
    await openArtConnect().catch(() => {});
    if (getOpenArtUiState().mode !== 'image2image') await openArtSetMode('image2image');
    await openArtApplySeed(seeded);
  }
}

export function openArtRevertImageEdits() {
  const staging = requireStaging();
  return withLocalBusy(async () => {
    const result = await revertImageEdits(staging.stagingId);
    openArtSetEditedStaging(result.staging);
    return result;
  });
}
