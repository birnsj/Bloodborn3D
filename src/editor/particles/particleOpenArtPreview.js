import { publicAssetUrl } from '../../io/assetFileApi.js';
import { emitterIsFlipbook } from '../../particles/particleOpenArtAssemble.js';

function textureEntry(registry, textureId) {
  if (!textureId) return null;
  return (registry?.assets || []).find((asset) => asset.id === textureId) || null;
}

function texturePreviewUrl(registry, textureId) {
  const entry = textureEntry(registry, textureId);
  if (!entry?.path) return null;
  const url = publicAssetUrl(entry.path);
  return entry.updatedAt ? `${url}?v=${entry.updatedAt}` : url;
}

function draftSheetTextureId(draft, kind) {
  const emitters = Array.isArray(draft?.emitters) ? draft.emitters : [];
  if (kind === 'flipbook') {
    return emitters.find((emitter) => emitterIsFlipbook(emitter))?.textureAssetId || null;
  }
  const spray = emitters.find((emitter) => emitter?.textureAssetId && !emitterIsFlipbook(emitter));
  return spray?.textureAssetId || null;
}

/** OpenArt sheet on the draft, or null for sample sprites. */
export function openArtDraftSheetEntry(registry, draft, kind) {
  const textureId = draftSheetTextureId(draft, kind);
  const entry = textureEntry(registry, textureId);
  if (!entry?.tags?.includes('openart')) return null;
  return entry;
}

/** Show a generated OpenArt sheet in the template. Sample sprites stay on the numbered grid. */
export function openArtDraftSheetPreviewUrl(registry, draft, kind) {
  const entry = openArtDraftSheetEntry(registry, draft, kind);
  if (!entry) return null;
  return texturePreviewUrl(registry, entry.id);
}
