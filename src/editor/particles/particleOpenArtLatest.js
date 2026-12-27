/**
 * Keep the last OpenArt particle generate in Visual FX, the same way
 * Meshy / Tripo keep the latest Result after the goblin empty state.
 * The particle file is not written until Save.
 */
import { assembleOpenArtParticleDefinition } from '../../particles/particleOpenArtAssemble.js';
import {
  playbackOpenArtSheetForImage,
  readImageDimensions,
} from '../../particles/particleOpenArtJobs.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';

export const PARTICLE_OPENART_LATEST_KEY = 'bb.particleOpenArtLatest';

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function readLatestParticleOpenArt() {
  const store = storage();
  if (!store) return null;
  try {
    const parsed = JSON.parse(store.getItem(PARTICLE_OPENART_LATEST_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.particleId || !parsed.definition) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLatestParticleOpenArt(record) {
  const store = storage();
  if (!store || !record?.particleId || !record?.definition) return null;
  const next = {
    particleId: record.particleId,
    definition: record.definition,
    textureId: record.textureId || null,
    kind: record.kind || null,
    prompt: record.prompt || '',
    dismissed: record.dismissed === true,
    updatedAt: Date.now(),
  };
  store.setItem(PARTICLE_OPENART_LATEST_KEY, JSON.stringify(next));
  return next;
}

export function clearLatestParticleOpenArt() {
  storage()?.removeItem(PARTICLE_OPENART_LATEST_KEY);
}

/**
 * The user threw this particle's unsaved edits away ("Don't Save" or Cancel). The record stays, so
 * the sheet is not rebuilt from the library either, but it is never restored again.
 */
export function dismissLatestParticleOpenArt(savedDefinition) {
  const latest = readLatestParticleOpenArt();
  if (!latest || latest.particleId !== savedDefinition?.id) return null;
  return writeLatestParticleOpenArt({ ...latest, definition: savedDefinition, dismissed: true });
}

function definitionUsesTexture(definition, textureId) {
  if (!definition || !textureId) return false;
  return (definition.emitters || []).some((emitter) => emitter?.textureAssetId === textureId);
}

function particleAssetUsesTexture(asset, textureId) {
  if (!asset || asset.kind !== 'particle' || !textureId) return false;
  if (asset.meta?.textureAssetId === textureId) return true;
  return Array.isArray(asset.meta?.textureAssetIds) && asset.meta.textureAssetIds.includes(textureId);
}

function savedParticleUsingTexture(registry, textureId, exceptId = null) {
  return (registry?.assets || []).find((asset) => (
    asset?.id !== exceptId && particleAssetUsesTexture(asset, textureId)
  )) || null;
}

/**
 * Restore a last OpenArt draft only onto the particle that owns that generate.
 * A saved particle keeps its file when that sheet was already saved as another FX.
 */
export function shouldRestoreLatestParticleOpenArt(latest, savedDefinition, registry) {
  if (!latest?.definition || latest.dismissed || !savedDefinition?.id) return false;
  if (latest.particleId !== savedDefinition.id) return false;
  if (!latest.textureId) return true;
  if (definitionUsesTexture(savedDefinition, latest.textureId)) return true;
  return !savedParticleUsingTexture(registry, latest.textureId, savedDefinition.id);
}

/** Newest imported OpenArt particle sheet, or null. */
export function newestOpenArtParticleTexture(registry) {
  const rows = (registry?.assets || []).filter((asset) => (
    asset?.kind === 'texture'
    && asset.tags?.includes('openart')
    && asset.tags?.includes('particle')
  ));
  rows.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  return rows[0] || null;
}

function fittedSheet(texture, imageSize) {
  const sheet = texture?.meta?.spriteSheet || {};
  if (!imageSize) return sheet;
  return playbackOpenArtSheetForImage(sheet, imageSize.width, imageSize.height);
}

function fitDefinitionSheet(definition, sheet) {
  if (!definition || !sheet?.columns || !sheet?.rows) return definition;
  return {
    ...definition,
    emitters: (definition.emitters || []).map((emitter) => {
      if (!emitter?.flipbook) return emitter;
      return {
        ...emitter,
        flipbook: {
          ...emitter.flipbook,
          columns: sheet.columns,
          rows: sheet.rows,
          frameCount: sheet.frameCount || emitter.flipbook.frameCount,
        },
      };
    }),
  };
}

async function readTexturePixelSize(texture) {
  const url = texture?.path ? publicAssetUrl(texture.path) : null;
  if (!url || typeof fetch !== 'function') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return readImageDimensions(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

/** Rebuild a draft from an imported OpenArt particle sheet. Does not save. */
export function draftFromOpenArtParticleTexture(draft, texture, imageSize = null) {
  if (!draft || !texture?.id) return null;
  const sheet = fittedSheet(texture, imageSize);
  const flipbook = texture.tags?.includes('flipbook');
  return assembleOpenArtParticleDefinition({
    draft,
    hint: texture.name || 'OpenArt particle',
    includeEmitters: !flipbook,
    includeFlipbooks: flipbook,
    emitterLoop: true,
    flipbookLoop: true,
    emitterColorRandom: true,
    flipbookColorRandom: true,
    spriteTextureId: flipbook ? null : texture.id,
    spriteSheet: sheet,
    flipbookTextureId: flipbook ? texture.id : null,
    flipbookColumns: sheet.columns,
    flipbookRows: sheet.rows,
    flipbookFps: flipbook ? (Number(sheet.fps) > 0 ? Number(sheet.fps) : 12) : 0,
    flipbookFrameCount: sheet.frameCount,
  });
}

/**
 * Latest stored generate, or a recovered draft from the newest OpenArt
 * particle sheet when nothing has been stored yet.
 */
export function resolveLatestParticleOpenArt(registry, draft) {
  const stored = readLatestParticleOpenArt();
  if (stored?.definition) return stored;
  const texture = newestOpenArtParticleTexture(registry);
  if (!texture || !draft) return null;
  // Do not paint the newest OpenArt sheet onto an unrelated saved effect.
  if (!definitionUsesTexture(draft, texture.id)) return null;
  const definition = draftFromOpenArtParticleTexture(draft, texture);
  if (!definition) return null;
  return writeLatestParticleOpenArt({
    particleId: draft.id,
    definition,
    textureId: texture.id,
    kind: texture.tags?.includes('flipbook') ? 'flipbook' : 'sprite',
    prompt: texture.meta?.generationPrompt || texture.name || '',
  });
}

function rewriteLatestSheet(latest, sheet) {
  const current = latest.definition.emitters?.find((emitter) => emitter?.flipbook)?.flipbook;
  if (
    current
    && Number(current.columns) === Number(sheet.columns)
    && Number(current.rows) === Number(sheet.rows)
    && Number(current.frameCount || 0) === Number(sheet.frameCount || current.frameCount || 0)
  ) {
    return latest;
  }
  if (!sheet?.columns || !sheet?.rows) return latest;
  return writeLatestParticleOpenArt({
    ...latest,
    definition: fitDefinitionSheet(latest.definition, sheet),
  });
}

/**
 * If the texture record already names the playable grid, rewrite a stale
 * latest draft before the picture is read.
 */
export function fitLatestParticleOpenArtToRegistry(latest, registry) {
  if (!latest?.definition || !latest.textureId) return latest;
  const texture = (registry?.assets || []).find((asset) => asset.id === latest.textureId) || null;
  const sheet = texture?.meta?.spriteSheet;
  if (!sheet?.columns || !sheet?.rows) return latest;
  return rewriteLatestSheet(latest, sheet);
}

/**
 * If a 2K sheet record was stored on a 1K picture, rewrite the latest draft
 * so Visual FX plays whole frames.
 */
export async function fitLatestParticleOpenArtToImage(latest, registry) {
  if (!latest?.definition || !latest.textureId) return latest;
  const texture = (registry?.assets || []).find((asset) => asset.id === latest.textureId) || null;
  if (!texture) return latest;
  const size = await readTexturePixelSize(texture);
  if (!size) return latest;
  return rewriteLatestSheet(latest, fittedSheet(texture, size));
}
