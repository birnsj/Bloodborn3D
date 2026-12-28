import { ASSET_KINDS } from './AssetRegistry.js';

/** Asset kinds whose on-disk JSON definition also stores `name`. */
export const DEFINITION_NAME_KINDS = new Set([
  ASSET_KINDS.material,
  ASSET_KINDS.prefab,
  ASSET_KINDS.lensflare,
  ASSET_KINDS.skybox,
  ASSET_KINDS.particle,
  ASSET_KINDS.controller,
  ASSET_KINDS.canvas,
  ASSET_KINDS.timeline,
]);

const MAX_ASSET_DISPLAY_NAME = 128;

/**
 * Trim and validate a Content Browser display name.
 * @returns {{ ok: true, name: string } | { ok: false, error: string }}
 */
export function normalizeAssetDisplayName(raw) {
  const name = String(raw ?? '').trim();
  if (!name) return { ok: false, error: 'Enter a name.' };
  if (name.length > MAX_ASSET_DISPLAY_NAME) {
    return { ok: false, error: `Name must be ${MAX_ASSET_DISPLAY_NAME} characters or fewer.` };
  }
  if (/[/\\]/.test(name)) {
    return { ok: false, error: 'Name cannot contain path separators.' };
  }
  return { ok: true, name };
}

/**
 * Whether this kind supports right-click Rename in the Asset Viewer.
 * Levels keep their own Rename Level… file rename.
 */
export function assetKindSupportsDisplayRename(kind) {
  const k = String(kind || '');
  if (!k || k === ASSET_KINDS.level) return false;
  return Object.values(ASSET_KINDS).includes(k);
}

/**
 * Apply a display-name rename to a registry entry (mutates a shallow copy).
 * Does not touch `path` or `id`.
 * @returns {{ entry: object, syncDefinition: boolean } | { error: string }}
 */
export function applyAssetDisplayRename(entry, rawName) {
  if (!entry?.id) return { error: 'Asset not found.' };
  if (!assetKindSupportsDisplayRename(entry.kind)) {
    return { error: entry.kind === ASSET_KINDS.level
      ? 'Use Rename Level… for level assets.'
      : 'This asset cannot be renamed.' };
  }
  const normalized = normalizeAssetDisplayName(rawName);
  if (!normalized.ok) return { error: normalized.error };
  if (entry.name === normalized.name) {
    return { entry: { ...entry }, syncDefinition: false, unchanged: true };
  }
  return {
    entry: {
      ...entry,
      name: normalized.name,
      updatedAt: Date.now(),
    },
    syncDefinition: DEFINITION_NAME_KINDS.has(entry.kind),
    unchanged: false,
  };
}
