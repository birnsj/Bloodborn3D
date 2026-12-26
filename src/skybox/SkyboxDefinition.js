import { createId } from '../core/ids.js';

/**
 * Engine-neutral Skybox object (project Content Browser asset, kind 'skybox').
 * Describes WHAT the sky is: an optional HDR/EXR environment image (a texture
 * asset id), a flat fallback colour, rotation, exposure and the lighting that
 * goes with it. How a renderer draws it lives in src/runtime/previewSky.js.
 */
export const SKYBOX_SCHEMA_VERSION = 1;

export const SKYBOX_ROTATION_MIN = 0;
export const SKYBOX_ROTATION_MAX = 360;
export const SKYBOX_EXPOSURE_MIN = 0.1;
export const SKYBOX_EXPOSURE_MAX = 4;
export const SKYBOX_INTENSITY_MAX = 10;
/** 0 = sky scene at infinite distance (does not move with the player); 1 = moves fully with the player. */
export const SKYBOX_PARALLAX_MIN = 0;
export const SKYBOX_PARALLAX_MAX = 1;
export const SKYBOX_CLOUD_OPACITY_MIN = 0;
export const SKYBOX_CLOUD_OPACITY_MAX = 1;
export const SKYBOX_CLOUD_SCROLL_MIN = 0;
export const SKYBOX_CLOUD_SCROLL_MAX = 1;
/** Slow default drift, in texture wraps per second. */
export const DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED = 0.02;
/** Level file base name (no extension), e.g. "city-skyline". Letters, digits, "-" and "_" only. */
const SKY_SCENE_LEVEL_RE = /^[A-Za-z0-9_-]+$/;

/**
 * `keyDirection` is the direction the key light comes FROM (before rotation).
 * @typedef {{
 *   keyColor: string, keyIntensity: number, keyDirection: [number, number, number],
 *   fillIntensity: number, rimIntensity: number,
 *   ambientColor: string, ambientIntensity: number,
 * }} SkyboxLighting
 */

/**
 * @typedef {{
 *   schemaVersion: number, type: 'skybox', id: string, name: string,
 *   imageAssetId: string|null, backgroundColor: string, groundColor: string,
 *   rotation: number, exposure: number, lighting: SkyboxLighting,
 *   skySceneLevel: string|null, parallaxScale: number, skySceneUseLighting: boolean,
 *   cloudTextureAssetId: string|null, cloudOpacity: number, cloudScrollSpeed: number,
 *   createdAt: number, updatedAt: number,
 * }} SkyboxDefinition
 */

export const DEFAULT_SKYBOX_LIGHTING = Object.freeze({
  keyColor: '#ffffff',
  keyIntensity: 1.4,
  keyDirection: Object.freeze([0.5, 0.8, 0.5]),
  fillIntensity: 0.4,
  rimIntensity: 0.25,
  ambientColor: '#ffffff',
  ambientIntensity: 0.3,
});

/** Ground disc colour in the editor previews (World Settings ignores it: levels have their own floors). */
export const DEFAULT_SKYBOX_GROUND_COLOR = '#3c3c3c';

const HEX_RE = /^#[0-9a-f]{6}$/i;

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function hexColor(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `#${(value & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  const s = String(value ?? '').trim();
  return HEX_RE.test(s) ? s.toLowerCase() : fallback;
}

function direction(value) {
  const src = Array.isArray(value) ? value : DEFAULT_SKYBOX_LIGHTING.keyDirection;
  const out = [0, 1, 2].map((i) => clamp(src[i], -10, 10, DEFAULT_SKYBOX_LIGHTING.keyDirection[i]));
  // A zero vector has no direction; fall back to the default sun.
  return out.every((n) => n === 0) ? [...DEFAULT_SKYBOX_LIGHTING.keyDirection] : out;
}

export function normalizeSkyboxLighting(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_SKYBOX_LIGHTING;
  return {
    keyColor: hexColor(src.keyColor, d.keyColor),
    keyIntensity: clamp(src.keyIntensity, 0, SKYBOX_INTENSITY_MAX, d.keyIntensity),
    keyDirection: direction(src.keyDirection),
    fillIntensity: clamp(src.fillIntensity, 0, SKYBOX_INTENSITY_MAX, d.fillIntensity),
    rimIntensity: clamp(src.rimIntensity, 0, SKYBOX_INTENSITY_MAX, d.rimIntensity),
    ambientColor: hexColor(src.ambientColor, d.ambientColor),
    ambientIntensity: clamp(src.ambientIntensity, 0, SKYBOX_INTENSITY_MAX, d.ambientIntensity),
  };
}

/** Level file base name for the sky scene, or null when none is set or the name is unsafe. */
export function normalizeSkySceneLevel(value) {
  const s = value == null ? '' : String(value).trim();
  return s && SKY_SCENE_LEVEL_RE.test(s) ? s : null;
}

/** Owned sky-map file name for a Skybox: `<skyboxId>-scene`. */
export function ownedSkySceneLevel(skyboxId) {
  const id = String(skyboxId || '').trim();
  return id ? normalizeSkySceneLevel(`${id}-scene`) : null;
}

/**
 * Text field input for the sky scene level: characters outside letters, digits, `-` and `_`
 * are dropped as typed. Returns null for an empty field. Kept per keystroke so a half-typed
 * name is not cleared by the draft normalizer.
 */
export function filterSkySceneLevelInput(value) {
  return String(value ?? '').replace(/[^A-Za-z0-9_-]/g, '') || null;
}

export function normalizeSkyboxDefinition(raw = {}) {
  const now = Date.now();
  const id = String(raw.id || createId('sky'));
  const imageAssetId = raw.imageAssetId == null || raw.imageAssetId === ''
    ? null
    : String(raw.imageAssetId);
  return {
    schemaVersion: SKYBOX_SCHEMA_VERSION,
    type: 'skybox',
    id,
    name: String(raw.name || id || 'Skybox'),
    imageAssetId,
    backgroundColor: hexColor(raw.backgroundColor, '#6b6f76'),
    groundColor: hexColor(raw.groundColor, DEFAULT_SKYBOX_GROUND_COLOR),
    rotation: clamp(raw.rotation, SKYBOX_ROTATION_MIN, SKYBOX_ROTATION_MAX, 0),
    exposure: clamp(raw.exposure, SKYBOX_EXPOSURE_MIN, SKYBOX_EXPOSURE_MAX, 1),
    lighting: normalizeSkyboxLighting(raw.lighting),
    skySceneLevel: normalizeSkySceneLevel(raw.skySceneLevel),
    parallaxScale: clamp(raw.parallaxScale, SKYBOX_PARALLAX_MIN, SKYBOX_PARALLAX_MAX, 0),
    // Off by default: the sky scene keeps its own lights unless the designer opts in.
    skySceneUseLighting: raw.skySceneUseLighting === true,
    cloudTextureAssetId: raw.cloudTextureAssetId == null || raw.cloudTextureAssetId === ''
      ? null
      : String(raw.cloudTextureAssetId),
    cloudOpacity: clamp(raw.cloudOpacity, SKYBOX_CLOUD_OPACITY_MIN, SKYBOX_CLOUD_OPACITY_MAX, 1),
    cloudScrollSpeed: clamp(
      raw.cloudScrollSpeed,
      SKYBOX_CLOUD_SCROLL_MIN,
      SKYBOX_CLOUD_SCROLL_MAX,
      DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED,
    ),
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

export function createSkyboxDefinition(partial = {}) {
  return normalizeSkyboxDefinition({ name: 'New Skybox', ...partial });
}

/**
 * Registry meta for Content Browser cards. It carries the full sky (not only a
 * summary) so previews can build their Sky Box list from the registry alone.
 * `registry` lets the HDR's file path ride along for a thumbnail.
 */
export function skyboxRegistryMeta(definition, registry = null) {
  const def = normalizeSkyboxDefinition(definition || {});
  const image = def.imageAssetId && registry?.assets
    ? registry.assets.find((a) => a.id === def.imageAssetId && a.kind === 'texture')
    : null;
  return {
    imageAssetId: def.imageAssetId,
    imageName: image?.name || null,
    backgroundColor: def.backgroundColor,
    groundColor: def.groundColor,
    previewColor: def.backgroundColor,
    rotation: def.rotation,
    exposure: def.exposure,
    lighting: def.lighting,
    skySceneLevel: def.skySceneLevel,
    parallaxScale: def.parallaxScale,
    skySceneUseLighting: def.skySceneUseLighting,
    cloudTextureAssetId: def.cloudTextureAssetId,
    cloudOpacity: def.cloudOpacity,
    cloudScrollSpeed: def.cloudScrollSpeed,
  };
}

/** Rebuild a definition from a registry entry (meta is the full sky, see above). */
export function skyboxFromRegistryEntry(entry) {
  if (!entry) return null;
  return normalizeSkyboxDefinition({
    ...(entry.meta || {}),
    id: entry.id,
    name: entry.name,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  });
}

export function skyboxDefinitionForDuplicate(source) {
  const def = normalizeSkyboxDefinition(source || {});
  return {
    name: `${def.name} Copy`,
    imageAssetId: def.imageAssetId,
    backgroundColor: def.backgroundColor,
    groundColor: def.groundColor,
    rotation: def.rotation,
    exposure: def.exposure,
    lighting: def.lighting,
    // The copy gets its own map after the new id exists. Do not share the source scene.
    skySceneLevel: null,
    parallaxScale: def.parallaxScale,
    skySceneUseLighting: def.skySceneUseLighting,
    cloudTextureAssetId: def.cloudTextureAssetId,
    cloudOpacity: def.cloudOpacity,
    cloudScrollSpeed: def.cloudScrollSpeed,
  };
}

export function skyboxDraftFingerprint(def) {
  if (!def) return '';
  const n = normalizeSkyboxDefinition(def);
  return JSON.stringify({
    name: n.name,
    imageAssetId: n.imageAssetId,
    backgroundColor: n.backgroundColor,
    groundColor: n.groundColor,
    rotation: n.rotation,
    exposure: n.exposure,
    lighting: n.lighting,
    skySceneLevel: n.skySceneLevel,
    parallaxScale: n.parallaxScale,
    skySceneUseLighting: n.skySceneUseLighting,
    cloudTextureAssetId: n.cloudTextureAssetId,
    cloudOpacity: n.cloudOpacity,
    cloudScrollSpeed: n.cloudScrollSpeed,
  });
}

export function isSkyboxDraftDirty(baseline, draft) {
  if (!baseline || !draft) return false;
  return skyboxDraftFingerprint(baseline) !== skyboxDraftFingerprint(draft);
}

const flat = (id, name, backgroundColor, lighting) => Object.freeze({
  id,
  name,
  imageAssetId: null,
  backgroundColor,
  rotation: 0,
  exposure: 1,
  lighting: normalizeSkyboxLighting(lighting),
});

/**
 * The flat-colour presets the previews shipped with. Also the seed content for
 * the project's Skyboxes folder and the fallback when the registry has none.
 */
export const BUILTIN_SKYBOXES = Object.freeze([
  flat('day', 'Day', '#9fc4e6', { keyColor: '#fff4e0', keyIntensity: 2.2, keyDirection: [0.6, 0.8, 0.4], fillIntensity: 0.5, rimIntensity: 0.3, ambientColor: '#bfd8f0', ambientIntensity: 0.4 }),
  flat('overcast', 'Overcast', '#b8bec6', { keyColor: '#e8ecf0', keyIntensity: 1.1, keyDirection: [0.3, 0.9, 0.3], fillIntensity: 0.7, rimIntensity: 0.1, ambientColor: '#d0d6dd', ambientIntensity: 0.6 }),
  flat('dawn', 'Dawn', '#f2b8a2', { keyColor: '#ffc9a0', keyIntensity: 1.6, keyDirection: [0.9, 0.3, 0.2], fillIntensity: 0.4, rimIntensity: 0.4, ambientColor: '#f0c8b8', ambientIntensity: 0.35 }),
  flat('sunset', 'Sunset', '#e07a4f', { keyColor: '#ffa060', keyIntensity: 1.9, keyDirection: [-0.8, 0.5, 0.3], fillIntensity: 0.35, rimIntensity: 0.5, ambientColor: '#d98f6a', ambientIntensity: 0.3 }),
  flat('night', 'Night', '#0b1224', { keyColor: '#9db4e8', keyIntensity: 0.6, keyDirection: [0.4, 0.9, -0.2], fillIntensity: 0.15, rimIntensity: 0.6, ambientColor: '#23324f', ambientIntensity: 0.25 }),
  flat('neutral', 'Neutral', '#6b6f76', { keyColor: '#ffffff', keyIntensity: 1.4, keyDirection: [0.5, 0.8, 0.5], fillIntensity: 0.4, rimIntensity: 0.25, ambientColor: '#ffffff', ambientIntensity: 0.3 }),
]);

/** Id of the HDR texture already in the project (Poly Haven studio, CC0). */
export const STUDIO_HDR_TEXTURE_ID = 'tex_batch1_studio';

/** Seed list for public/assets/Skyboxes: the studio HDR sky plus the flat presets. */
export function seedSkyboxDefinitions() {
  return [
    {
      id: 'sky_studio_hdr',
      name: 'Studio HDR',
      imageAssetId: STUDIO_HDR_TEXTURE_ID,
      backgroundColor: '#3a3f48',
      rotation: 0,
      exposure: 1,
      lighting: {
        keyColor: '#ffffff',
        // The HDR already lights and reflects, so the lights only add a little shaping.
        keyIntensity: 0.5,
        keyDirection: [0.5, 0.8, 0.5],
        fillIntensity: 0.15,
        rimIntensity: 0.15,
        ambientColor: '#ffffff',
        ambientIntensity: 0.1,
      },
    },
    ...BUILTIN_SKYBOXES.map((s) => ({ ...s, id: `sky_${s.id}` })),
  ];
}
