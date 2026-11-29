import { createId } from '../core/ids.js';
import {
  createLensflareFromPreset,
  normalizeLensflareElements,
  normalizeLensflareSpread,
  LENSFLARE_DEFAULT_SPREAD,
} from '../components/LightComponent.js';

/** Engine-neutral named lensflare stack (project Content Browser asset). */
export const LENSFLARE_SCHEMA_VERSION = 1;

/**
 * @typedef {{
 *   id: string,
 *   textureAssetId: string,
 *   color: string,
 *   size: number,
 *   distance: number,
 *   opacity: number,
 *   falloff: number,
 *   enabled: boolean,
 * }} LensflareElementDef
 */

/**
 * @typedef {{
 *   schemaVersion: number,
 *   type: 'lensflare',
 *   id: string,
 *   name: string,
 *   spread: number,
 *   elements: LensflareElementDef[],
 *   createdAt: number,
 *   updatedAt: number,
 * }} LensflareDefinition
 */

export function createLensflareDefinition(partial = {}) {
  const now = Date.now();
  const fromPreset = partial.preset
    ? createLensflareFromPreset(partial.preset)
    : null;
  return normalizeLensflareDefinition({
    schemaVersion: LENSFLARE_SCHEMA_VERSION,
    type: 'lensflare',
    id: partial.id || createId('flare'),
    name: partial.name || 'New Lensflare',
    spread: partial.spread ?? LENSFLARE_DEFAULT_SPREAD,
    elements: partial.elements ?? fromPreset ?? createLensflareFromPreset('soft'),
    createdAt: partial.createdAt || now,
    updatedAt: partial.updatedAt || now,
  });
}

export function normalizeLensflareDefinition(raw = {}) {
  const now = Date.now();
  const id = String(raw.id || createId('flare'));
  const elements = normalizeLensflareElements(raw.elements);
  return {
    schemaVersion: LENSFLARE_SCHEMA_VERSION,
    type: 'lensflare',
    id,
    name: String(raw.name || id || 'Lensflare'),
    spread: normalizeLensflareSpread(raw.spread),
    elements: elements.length ? elements : createLensflareFromPreset('soft'),
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

/**
 * Registry meta for Content Browser / Asset Viewer cards.
 * When `registry` is provided, resolves the first element's texture path for a real thumbnail.
 */
export function lensflareRegistryMeta(definition, registry = null) {
  const def = normalizeLensflareDefinition(definition || {});
  const first = (def.elements || []).find((el) => el.enabled !== false)
    || def.elements[0]
    || null;
  const textureId = first?.textureAssetId || null;
  let previewPath = null;
  if (textureId && registry?.assets) {
    const tex = registry.assets.find((a) => a.id === textureId && a.kind === 'texture');
    if (tex?.path) previewPath = tex.path;
  }
  // Seed / imported textures conventionally live at textures/<id>.png
  if (!previewPath && textureId && /^[\w.-]+$/.test(textureId)) {
    previewPath = `textures/${textureId}.png`;
  }
  return {
    elementCount: def.elements.length,
    previewColor: first?.color || '#ffffff',
    previewTextureAssetId: textureId,
    ...(previewPath ? { previewPath } : {}),
  };
}

export function lensflareDefinitionForDuplicate(source) {
  const def = normalizeLensflareDefinition(source || {});
  return {
    name: `${def.name} Copy`,
    spread: def.spread,
    elements: def.elements.map((el, i) => ({
      ...el,
      id: `flare_${i}`,
    })),
  };
}

export function lensflareDraftFingerprint(def) {
  if (!def) return '';
  const n = normalizeLensflareDefinition(def);
  return JSON.stringify({
    name: n.name,
    spread: n.spread,
    elements: n.elements,
  });
}

export function isLensflareDraftDirty(baseline, draft) {
  if (!baseline || !draft) return false;
  return lensflareDraftFingerprint(baseline) !== lensflareDraftFingerprint(draft);
}
