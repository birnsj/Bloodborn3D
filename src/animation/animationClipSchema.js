/**
 * Engine-neutral Animation clip documents (Animation workspace).
 * Tracks are plain path / valueType / times / values — no Three.js types.
 */

export const ANIMATION_CLIP_SCHEMA_VERSION = 1;
export const MIN_SUPPORTED_ANIMATION_CLIP_SCHEMA_VERSION = 1;

/** Reject clips this build would silently strip on the next save. */
export function assertSupportedAnimationClipSchemaVersion(version) {
  if (version == null || version === '') return MIN_SUPPORTED_ANIMATION_CLIP_SCHEMA_VERSION;
  if (!Number.isInteger(version)) {
    throw new Error(`Invalid animation schemaVersion: ${JSON.stringify(version)}`);
  }
  if (version < MIN_SUPPORTED_ANIMATION_CLIP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported animation schemaVersion ${version}: minimum is ${MIN_SUPPORTED_ANIMATION_CLIP_SCHEMA_VERSION}.`,
    );
  }
  if (version > ANIMATION_CLIP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported animation schemaVersion ${version}: this editor supports versions ${MIN_SUPPORTED_ANIMATION_CLIP_SCHEMA_VERSION}–${ANIMATION_CLIP_SCHEMA_VERSION}. Update the editor to open this clip.`,
    );
  }
  return version;
}

/** @typedef {'vector3'|'quaternion'|'number'|'bool'|'color'} AnimValueType */

/** @typedef {{
 *   path: string,
 *   valueType: AnimValueType,
 *   times: number[],
 *   values: number[],
 * }} AnimTrack */

/** @typedef {{
 *   kind: string,
 *   prompt: string|null,
 *   meshyMotionTaskId: string|null,
 *   meshyAnimateTaskId: string|null,
 *   sourceClipName: string|null,
 * }} AnimSourceMeta */

/** @typedef {{
 *   schemaVersion: number,
 *   id: string,
 *   name: string,
 *   duration: number,
 *   tracks: AnimTrack[],
 *   characterId: string|null,
 *   meshAssetId: string|null,
 *   source: AnimSourceMeta,
 *   createdAt: number,
 *   updatedAt: number,
 * }} AnimationClipDoc */

const VALUE_TYPES = new Set(['vector3', 'quaternion', 'number', 'bool', 'color']);

export function createEmptyAnimationIndex() {
  return {
    schemaVersion: ANIMATION_CLIP_SCHEMA_VERSION,
    animations: [],
    library: { itemOrder: [], categories: {} },
  };
}

export function normalizeAnimationLibrary(raw) {
  const categories = {};
  const rawCats = raw?.categories && typeof raw.categories === 'object' && !Array.isArray(raw.categories)
    ? raw.categories
    : {};
  for (const [id, value] of Object.entries(rawCats)) {
    if (!id || typeof id !== 'string') continue;
    const name = String(value?.name || id).trim() || 'Category';
    const entry = { name };
    if (value?.iconColor) entry.iconColor = String(value.iconColor);
    categories[id] = entry;
  }
  const itemOrder = Array.isArray(raw?.itemOrder)
    ? raw.itemOrder.map((id) => String(id || '')).filter(Boolean)
    : [];
  return { itemOrder, categories };
}

export function normalizeAnimTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const path = String(raw.path || raw.name || '').trim();
  if (!path) return null;
  let valueType = String(raw.valueType || raw.type || '').trim();
  if (valueType === 'vector') valueType = 'vector3';
  if (!VALUE_TYPES.has(valueType)) return null;
  const times = Array.isArray(raw.times)
    ? raw.times.map((t) => Number(t)).filter((t) => Number.isFinite(t))
    : [];
  const values = Array.isArray(raw.values)
    ? raw.values.map((v) => Number(v)).filter((v) => Number.isFinite(v))
    : [];
  if (!times.length || !values.length) return null;
  return { path, valueType, times, values };
}

export function normalizeAnimSource(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    kind: String(src.kind || 'unknown').trim() || 'unknown',
    prompt: src.prompt ? String(src.prompt) : null,
    meshyMotionTaskId: src.meshyMotionTaskId ? String(src.meshyMotionTaskId) : null,
    meshyAnimateTaskId: src.meshyAnimateTaskId ? String(src.meshyAnimateTaskId) : null,
    sourceClipName: src.sourceClipName ? String(src.sourceClipName) : null,
  };
}

export function normalizeAnimationClip(raw) {
  if (!raw || typeof raw !== 'object') return null;
  try {
    assertSupportedAnimationClipSchemaVersion(raw.schemaVersion);
  } catch {
    return null;
  }
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const tracks = Array.isArray(raw.tracks)
    ? raw.tracks.map(normalizeAnimTrack).filter(Boolean)
    : [];
  if (!tracks.length) return null;
  const duration = Number(raw.duration);
  return {
    schemaVersion: ANIMATION_CLIP_SCHEMA_VERSION,
    id,
    name: String(raw.name || id).trim() || id,
    duration: Number.isFinite(duration) && duration >= 0 ? duration : 0,
    tracks,
    characterId: raw.characterId ? String(raw.characterId) : null,
    meshAssetId: raw.meshAssetId ? String(raw.meshAssetId) : null,
    source: normalizeAnimSource(raw.source),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function normalizeAnimationIndex(raw) {
  const empty = createEmptyAnimationIndex();
  if (!raw || typeof raw !== 'object') return empty;
  const animations = Array.isArray(raw.animations)
    ? raw.animations.map(summarizeAnimationClip).filter(Boolean)
    : [];
  return {
    schemaVersion: ANIMATION_CLIP_SCHEMA_VERSION,
    animations,
    library: normalizeAnimationLibrary(raw.library),
  };
}

/**
 * Index entry — no track payloads.
 * Accepts full docs or already-summarized rows.
 */
export function summarizeAnimationClip(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const duration = Number(raw.duration);
  return {
    id,
    name: String(raw.name || id).trim() || id,
    duration: Number.isFinite(duration) && duration >= 0 ? duration : 0,
    characterId: raw.characterId ? String(raw.characterId) : null,
    meshAssetId: raw.meshAssetId ? String(raw.meshAssetId) : null,
    source: normalizeAnimSource(raw.source),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function createAnimationClipDoc({
  id,
  name,
  duration = 0,
  tracks = [],
  characterId = null,
  meshAssetId = null,
  source = null,
} = {}) {
  const now = Date.now();
  return normalizeAnimationClip({
    id,
    name,
    duration,
    tracks,
    characterId,
    meshAssetId,
    source,
    createdAt: now,
    updatedAt: now,
  });
}

/** Stable play name in Characters / preview lists. */
export function libraryClipPlayName(docOrId) {
  const id = typeof docOrId === 'string' ? docOrId : docOrId?.id;
  return id ? `Library/${id}` : null;
}
