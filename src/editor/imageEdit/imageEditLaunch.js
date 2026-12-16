/**
 * Ways into Edit Image: the right-click item on textures (Content Browser / Asset Viewer),
 * Project Art images, and OpenArt results. Each builds an image source and opens the dialog.
 */
import { findAsset } from '../../assets/AssetRegistry.js';
import { DEFAULT_IMAGE_EDIT_TEXTURE_ID } from '../assets/defaultPreviewAssets.js';
import { SEND_TO_WHITEBOARD_LABEL } from '../canvas/sendToWhiteboard.js';
import { isEditableImageName, mimeFromFileName } from './imageEditRecipe.js';
import { getImageEditState, openImageEdit } from './imageEditStore.js';
import { openArtApplyImageFile } from '../openart/openArtImageEdit.js';

export const EDIT_IMAGE_LABEL = 'Edit Image';

function baseName(path = '') {
  return String(path).split(/[?#]/)[0].split(/[\\/]/).pop() || '';
}

function textureUrl(asset) {
  const path = asset?.path;
  if (path) {
    if (/^(https?:|blob:|\/)/.test(path)) return path;
    return `/assets/${String(path).replace(/^assets\//, '')}`;
  }
  return asset?.url || null;
}

/** A texture asset (Textures/, tiling or PBR maps included), or null when it cannot be edited. */
export function imageSourceFromAsset(asset) {
  if ((asset?.kind || asset?.type) !== 'texture') return null;
  const url = textureUrl(asset);
  const fileName = baseName(asset.path || asset.url);
  if (!url || !isEditableImageName(fileName)) return null;
  const meta = asset.meta && typeof asset.meta === 'object' ? asset.meta : {};
  return {
    url,
    name: asset.name || fileName,
    fileName,
    mime: mimeFromFileName(fileName),
    origin: 'texture',
    assetId: asset.id || null,
    folder: asset.folder || null,
    generationPrompt: typeof meta.generationPrompt === 'string' ? meta.generationPrompt : '',
    originalGenerationPrompt: typeof meta.originalGenerationPrompt === 'string'
      ? meta.originalGenerationPrompt
      : '',
  };
}

/** A Project Art library image (`url` is passed in so this file needs no store import). */
export function imageSourceFromProjectArt(item, url) {
  if (!item || !url) return null;
  const rel = String(item.relativePath || '');
  const fileName = baseName(rel) || baseName(item.title) || 'image.png';
  const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
  const prov = item.provenance && typeof item.provenance === 'object' ? item.provenance : {};
  return {
    url,
    name: item.title || fileName,
    fileName,
    mime: mimeFromFileName(fileName),
    origin: 'projectArt',
    folder,
    itemId: item.id || null,
    generationPrompt: typeof item.generationPrompt === 'string' ? item.generationPrompt : '',
    originalGenerationPrompt: typeof item.originalGenerationPrompt === 'string'
      ? item.originalGenerationPrompt
      : '',
    provenanceFinalPrompt: typeof prov.finalPrompt === 'string' ? prov.finalPrompt : '',
  };
}

/**
 * The image currently shown as an OpenArt result. With a `stagingId` the dialog also offers
 * Apply to Result, which replaces the staged picture (same as the strip under the preview).
 */
export function imageSourceFromOpenArt({
  previewUrl,
  name = 'OpenArt result',
  fileName = 'openart-result.png',
  stagingId = null,
  generationPrompt = '',
  originalGenerationPrompt = '',
  provenanceFinalPrompt = '',
} = {}) {
  if (!previewUrl) return null;
  return {
    url: previewUrl,
    name,
    fileName,
    mime: mimeFromFileName(fileName),
    origin: 'openart',
    stagingId,
    generationPrompt: typeof generationPrompt === 'string' ? generationPrompt : '',
    originalGenerationPrompt: typeof originalGenerationPrompt === 'string'
      ? originalGenerationPrompt
      : '',
    provenanceFinalPrompt: typeof provenanceFinalPrompt === 'string' ? provenanceFinalPrompt : '',
    apply: stagingId ? (file) => openArtApplyImageFile(file, { stagingId }) : null,
  };
}

/**
 * Engine Content sample used when the Image Editor opens with nothing selected.
 * Folder is cleared so Save as New Texture writes under Project Content, not Engine Content.
 */
export function imageSourceFromDefaultEngineTexture(registry) {
  const asset = findAsset(registry, DEFAULT_IMAGE_EDIT_TEXTURE_ID);
  const source = imageSourceFromAsset(asset);
  if (!source) return null;
  return { ...source, folder: null, isDefaultSample: true };
}

/**
 * If the Image Editor has no picture yet, open the Engine Content verify checker.
 * Returns true when a source is (or already was) ready.
 */
export function ensureImageEditSource(registry) {
  if (getImageEditState().source) return true;
  const source = imageSourceFromDefaultEngineTexture(registry);
  if (!source) return false;
  openImageEdit(source);
  return true;
}

/** Open the dialog; returns false (and does nothing) when the source is not editable. */
export function editImage(source) {
  if (!source) return false;
  openImageEdit(source);
  return true;
}

/**
 * Context-menu items for a texture asset: [] for anything else.
 * Optional `onSendToWhiteboard` adds Send to Whiteboard when the host can open the board.
 */
export function imageAssetMenuItems(asset, { onSendToWhiteboard = null } = {}) {
  if ((asset?.kind || asset?.type) !== 'texture') return [];
  const source = imageSourceFromAsset(asset);
  const items = [{
    id: 'edit-image',
    label: EDIT_IMAGE_LABEL,
    // Compressed (.ktx2) and HDR/EXR textures cannot be decoded as a picture here.
    disabled: !source,
    onSelect: () => { editImage(source); },
  }];
  if (typeof onSendToWhiteboard === 'function') {
    items.push({
      id: 'send-whiteboard',
      label: SEND_TO_WHITEBOARD_LABEL,
      disabled: !source,
      onSelect: () => { onSendToWhiteboard(asset); },
    });
  }
  return items;
}
