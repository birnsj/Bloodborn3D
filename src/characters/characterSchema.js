/**
 * Engine-neutral Character documents (Characters workspace).
 * No Three.js types — meshAssetId references AssetRegistry mesh entries.
 */

import { normalizeWorldPlay, mergeWorldPlay, DEFAULT_WORLD_PLAY } from '../core/worldPlay.js';
import { normalizePlayerPawnHierarchy } from './playerPawnHierarchy.js';
import { normalizeLocomotionSettings } from './locomotion.js';
import { ownedCharacterPrefabId } from './characterPrefab.js';

/** Current character document schema. Bump only with an explicit migrate step below. */
export const CHARACTER_SCHEMA_VERSION = 2;
/** Oldest version normalizeCharacter will accept (legacy files missing the field count as 1). */
export const MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION = 1;
export { DEFAULT_WORLD_PLAY as DEFAULT_CHARACTER_PLAY };

/**
 * Reject characters this build would silently strip on the next save (mirrors level schema gate).
 * @param {unknown} version
 * @returns {number} resolved from-version (1 when the field was omitted)
 */
export function assertSupportedCharacterSchemaVersion(version) {
  if (version == null || version === '') return MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION;
  if (!Number.isInteger(version)) {
    throw new Error(`Invalid character schemaVersion: ${JSON.stringify(version)}`);
  }
  if (version < MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported character schemaVersion ${version}: minimum is ${MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION}.`,
    );
  }
  if (version > CHARACTER_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported character schemaVersion ${version}: this editor supports versions ${MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION}–${CHARACTER_SCHEMA_VERSION}. Update the editor to open this character.`,
    );
  }
  return version;
}

/** v1 → v2: Characters own a Prefab. Missing prefabId is derived from the character id. */
function migrateCharacterV1toV2(doc) {
  const prefabId = String(doc.prefabId || '').trim() || ownedCharacterPrefabId(doc.id);
  return { ...doc, prefabId, schemaVersion: 2 };
}

/**
 * Apply known migrations from `fromVersion` up to CHARACTER_SCHEMA_VERSION.
 * @param {object} doc
 * @param {number} fromVersion
 */
export function migrateCharacterDoc(doc, fromVersion) {
  let next = doc;
  let v = fromVersion;
  if (v === 1) {
    next = migrateCharacterV1toV2(next);
    v = 2;
  }
  if (v !== CHARACTER_SCHEMA_VERSION) {
    throw new Error(
      `Character schema migration missing for version ${fromVersion} → ${CHARACTER_SCHEMA_VERSION}`,
    );
  }
  const prefabId = String(next.prefabId || '').trim() || ownedCharacterPrefabId(next.id);
  return { ...next, prefabId, schemaVersion: CHARACTER_SCHEMA_VERSION };
}

/**
 * Horizontal death-shove aim (world XZ). Preview face-on from −Z: forward = +Z
 * (knock away from camera); left/right = −X/+X.
 * `random` = no pad cell selected (pick direction at hit time).
 * `drop` = no horizontal shove (gravity only).
 */
export const RAGDOLL_IMPULSE_AIMS = Object.freeze([
  'random',
  'drop',
  'forward',
  'forwardRight',
  'right',
  'backRight',
  'back',
  'backLeft',
  'left',
  'forwardLeft',
]);

/** Body that receives the death / hit impulse. */
export const RAGDOLL_IMPULSE_TARGETS = Object.freeze([
  'hips',
  'chest',
  'head',
  'leftArm',
  'rightArm',
  'leftHand',
  'rightHand',
  'leftLeg',
  'rightLeg',
  'leftFoot',
  'rightFoot',
]);

/** Display labels for impulse target dropdowns. */
export const RAGDOLL_IMPULSE_TARGET_LABELS = Object.freeze({
  hips: 'Hips',
  chest: 'Chest',
  head: 'Head',
  leftArm: 'Left arm',
  rightArm: 'Right arm',
  leftHand: 'Left hand',
  rightHand: 'Right hand',
  leftLeg: 'Left leg',
  rightLeg: 'Right leg',
  leftFoot: 'Left foot',
  rightFoot: 'Right foot',
});

/** Default preview / authored ragdoll tuning (meters, Rapier densities). */
export const DEFAULT_CHARACTER_RAGDOLL = Object.freeze({
  enabled: false,
  gravityScale: 1,
  /** Preview sim clock (1 = realtime). Live-applied; does not rebuild the limp. */
  simulationSpeed: 1,
  radiusScale: 1,
  densityScale: 1.05,
  /** Play-tested dead-weight drag (2026-12-21 ragdoll-test-room). */
  linearDamping: 0.45,
  /** Higher base spin drag; arms get an extra multiplier in the preview sim. */
  angularDamping: 1.55,
  floorFriction: 1.05,
  bodyFriction: 0.95,
  restitution: 0,
  /** Play-tested shove — matches the Play HUD Force default. */
  impulseStrength: 0.68,
  /** Keep very low — torque + free hips/shoulders was twisting him into a ball. */
  torqueStrength: 0.0015,
  impulseUpBias: 0.12,
  /** Default Test / Apply shove is straight ahead; `random` remains a named aim. */
  impulseAim: 'forward',
  impulseTarget: 'hips',
  /**
   * Seconds the limp must stay nearly still after a hit before auto-Reset
   * (Sim length). Live-applied; does not rebuild the limp.
   */
  settleStillSeconds: 2.75,
  includeArms: true,
  includeHead: true,
  /** Always on. Hands are part of the limp; saved false is ignored. */
  includeHands: true,
  includeFeet: true,
  /** Limbs hit torso + opposite limbs; same-side stacks stay off (bind-pose safe). */
  selfCollision: true,
  /** Revolute limits on knees / elbows / ankles / spine. */
  jointLimits: true,
  /** Quick setup dropdowns (Ragdoll Editor). */
  bodyPresets: Object.freeze({
    height: 'adult',
    build: 'average',
    weight: 'average',
  }),
  /** Sparse `parentKey>childKey` → { limitMin, limitMax } radians. */
  jointOverrides: Object.freeze({}),
});

/** @typedef {{
 *   enabled: boolean,
 *   gravityScale: number,
 *   simulationSpeed: number,
 *   radiusScale: number,
 *   densityScale: number,
 *   linearDamping: number,
 *   angularDamping: number,
 *   floorFriction: number,
 *   bodyFriction: number,
 *   restitution: number,
 *   impulseStrength: number,
 *   torqueStrength: number,
 *   impulseUpBias: number,
 *   impulseAim: 'random'|'drop'|'forward'|'forwardRight'|'right'|'backRight'|'back'|'backLeft'|'left'|'forwardLeft',
 *   impulseTarget: 'hips'|'chest'|'head'|'leftArm'|'rightArm'|'leftHand'|'rightHand'|'leftLeg'|'rightLeg'|'leftFoot'|'rightFoot',
 *   settleStillSeconds: number,
 *   includeArms: boolean,
 *   includeHead: boolean,
 *   includeHands: boolean, // always true after normalize; saved false is ignored
 *   includeFeet: boolean,
 *   selfCollision: boolean,
 *   jointLimits: boolean,
 *   bodyPresets: { height: string, build: string, weight: string },
 *   jointOverrides: Record<string, { limitMin: number, limitMax: number }>,
 * }} CharacterRagdollSettings */

/** @typedef {{
 *   defaultClip: string|null,
 *   locomotion?: object,  // optional player movement clips, see characters/locomotion.js
 * }} CharacterAnimSettings */

/** @typedef {{
 *   schemaVersion: number,
 *   id: string,
 *   name: string,
 *   meshAssetId: string,
 *   heightMeters: number|null,
 *   meshyRigTaskId: string|null,
 *   settings: CharacterAnimSettings,
 *   ragdoll: CharacterRagdollSettings,
 *   play: object,
 *   pawn: { nodes: Array<object> },
 *   prefabId: string,
 *   createdAt: number,
 *   updatedAt: number,
 * }} CharacterDoc */

export function createEmptyCharacterIndex() {
  return {
    schemaVersion: CHARACTER_SCHEMA_VERSION,
    characters: [],
    library: { itemOrder: [], categories: {} },
  };
}

export function normalizeCharacterSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const clip = src.defaultClip == null || src.defaultClip === ''
    ? null
    : String(src.defaultClip);
  const out = { defaultClip: clip };
  // Optional and sparse: documents without player locomotion clips keep their exact previous shape.
  const locomotion = normalizeLocomotionSettings(src.locomotion);
  if (locomotion) out.locomotion = locomotion;
  return out;
}

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pickEnum(value, allowed, fallback) {
  const s = String(value || '').trim();
  return allowed.includes(s) ? s : fallback;
}

/**
 * Sparse joint limit overrides (`parent>child` → radians).
 * @param {unknown} raw
 * @returns {Record<string, { limitMin: number, limitMax: number }>}
 */
export function normalizeRagdollJointOverrides(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const k = String(key || '').trim();
    if (!k.includes('>') || k.includes('..')) continue;
    if (!value || typeof value !== 'object') continue;
    let lo = Number(value.limitMin);
    let hi = Number(value.limitMax);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    lo = Math.min(Math.PI, Math.max(-Math.PI, lo));
    hi = Math.min(Math.PI, Math.max(-Math.PI, hi));
    if (lo > hi) {
      const t = lo;
      lo = hi;
      hi = t;
    }
    out[k] = { limitMin: lo, limitMax: hi };
  }
  return out;
}

export function normalizeCharacterRagdoll(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_CHARACTER_RAGDOLL;
  // Inline body-preset ids (same vocabulary as ragdollBodyPresets.js) — no import cycle.
  const bp = src.bodyPresets && typeof src.bodyPresets === 'object' ? src.bodyPresets : {};
  const heightIds = ['child', 'teen', 'adultShort', 'adult', 'adultTall'];
  const buildIds = ['slim', 'average', 'stocky', 'bulky'];
  const weightIds = ['light', 'average', 'heavy', 'massive'];
  const bodyPresets = {
    height: heightIds.includes(String(bp.height || '')) ? String(bp.height) : d.bodyPresets.height,
    build: buildIds.includes(String(bp.build || '')) ? String(bp.build) : d.bodyPresets.build,
    weight: weightIds.includes(String(bp.weight || '')) ? String(bp.weight) : d.bodyPresets.weight,
  };
  return {
    // Preview session owns Enable — never treat saved JSON as turning limp on.
    enabled: false,
    gravityScale: clampNum(src.gravityScale, 0.05, 3, d.gravityScale),
    simulationSpeed: clampNum(src.simulationSpeed, 0.05, 2, d.simulationSpeed),
    radiusScale: clampNum(src.radiusScale, 0.25, 2.5, d.radiusScale),
    densityScale: clampNum(src.densityScale, 0.15, 4, d.densityScale),
    linearDamping: clampNum(src.linearDamping, 0, 5, d.linearDamping),
    angularDamping: clampNum(src.angularDamping, 0, 5, d.angularDamping),
    floorFriction: clampNum(src.floorFriction, 0, 2, d.floorFriction),
    bodyFriction: clampNum(src.bodyFriction, 0, 2, d.bodyFriction),
    restitution: clampNum(src.restitution, 0, 0.8, d.restitution),
    // Soft ceiling — stronger shove stretches impulse joints and shreds the skin mesh.
    impulseStrength: clampNum(src.impulseStrength, 0, 1.5, d.impulseStrength),
    torqueStrength: clampNum(src.torqueStrength, 0, 0.12, d.torqueStrength),
    impulseUpBias: clampNum(src.impulseUpBias, 0, 2, d.impulseUpBias),
    impulseAim: pickEnum(src.impulseAim, RAGDOLL_IMPULSE_AIMS, d.impulseAim),
    impulseTarget: pickEnum(src.impulseTarget, RAGDOLL_IMPULSE_TARGETS, d.impulseTarget),
    settleStillSeconds: clampNum(src.settleStillSeconds, 0.25, 8, d.settleStillSeconds),
    includeArms: src.includeArms !== false,
    includeHead: src.includeHead !== false,
    // Hands stay in the limp. Saved `includeHands: false` is ignored so wrists
    // are not left in bind pose while the forearm ragdolls.
    includeHands: true,
    includeFeet: src.includeFeet !== false,
    selfCollision: typeof src.selfCollision === 'boolean' ? src.selfCollision : d.selfCollision,
    jointLimits: typeof src.jointLimits === 'boolean' ? src.jointLimits : d.jointLimits,
    bodyPresets,
    jointOverrides: normalizeRagdollJointOverrides(src.jointOverrides),
  };
}

export function normalizeCharacter(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let fromVersion;
  try {
    fromVersion = assertSupportedCharacterSchemaVersion(raw.schemaVersion);
  } catch {
    return null;
  }
  const id = String(raw.id || '').trim();
  const meshAssetId = String(raw.meshAssetId || '').trim();
  if (!id || !meshAssetId) return null;
  const height = raw.heightMeters == null || raw.heightMeters === ''
    ? null
    : Number(raw.heightMeters);
  const normalized = {
    schemaVersion: fromVersion,
    id,
    name: String(raw.name || id).trim() || id,
    meshAssetId,
    heightMeters: Number.isFinite(height) && height > 0 ? height : null,
    meshyRigTaskId: raw.meshyRigTaskId ? String(raw.meshyRigTaskId) : null,
    settings: normalizeCharacterSettings(raw.settings),
    ragdoll: normalizeCharacterRagdoll(raw.ragdoll),
    play: normalizeWorldPlay(raw.play),
    pawn: normalizePlayerPawnHierarchy(raw.pawn),
    prefabId: String(raw.prefabId || '').trim() || ownedCharacterPrefabId(id),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
  try {
    return migrateCharacterDoc(normalized, fromVersion);
  } catch {
    return null;
  }
}

export function mergeCharacterPlay(base, partial) {
  return mergeWorldPlay(base || DEFAULT_WORLD_PLAY, partial);
}

export function normalizeCharacterLibrary(raw) {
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

export function normalizeCharacterIndex(raw) {
  const empty = createEmptyCharacterIndex();
  if (!raw || typeof raw !== 'object') return empty;
  try {
    assertSupportedCharacterSchemaVersion(raw.schemaVersion ?? MIN_SUPPORTED_CHARACTER_SCHEMA_VERSION);
  } catch {
    return empty;
  }
  const list = Array.isArray(raw.characters)
    ? raw.characters.map(normalizeCharacter).filter(Boolean)
    : [];
  return {
    schemaVersion: CHARACTER_SCHEMA_VERSION,
    characters: list,
    library: normalizeCharacterLibrary(raw.library),
  };
}

export function createCharacterDoc({
  id,
  name,
  meshAssetId,
  heightMeters = null,
  meshyRigTaskId = null,
  settings = null,
  ragdoll = null,
  play = null,
  pawn = null,
  prefabId = null,
} = {}) {
  const now = Date.now();
  return normalizeCharacter({
    id,
    name,
    meshAssetId,
    heightMeters,
    meshyRigTaskId,
    settings,
    ragdoll,
    play,
    pawn,
    prefabId,
    createdAt: now,
    updatedAt: now,
  });
}
