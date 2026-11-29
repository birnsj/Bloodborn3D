import { createId } from '../core/ids.js';
import {
  createLensflareFromPreset,
  normalizeLensflareElements,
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
    elements: elements.length ? elements : createLensflareFromPreset('soft'),
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

/** Registry meta for Content Browser / Asset Viewer cards. */
export function lensflareRegistryMeta(definition) {
  const def = normalizeLensflareDefinition(definition || {});
  return {
    elementCount: def.elements.length,
    previewColor: def.elements[0]?.color || '#ffffff',
  };
}

export function lensflareDefinitionForDuplicate(source) {
  const def = normalizeLensflareDefinition(source || {});
  return {
    name: `${def.name} Copy`,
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
    elements: n.elements,
  });
}

export function isLensflareDraftDirty(baseline, draft) {
  if (!baseline || !draft) return false;
  return lensflareDraftFingerprint(baseline) !== lensflareDraftFingerprint(draft);
}
