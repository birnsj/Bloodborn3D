import { Component } from '../core/Component.js';

/**
 * Scene light. Position/rotation from owning Actor transform (editor units).
 * Intensity/range authored for Three.js adapters.
 *
 * Batch 3 adds hemisphere / rectArea types, shadow camera & bias, decay/power,
 * targetActorId, spot projection map, lensflare elements, and helper toggle.
 * Defaults match pre-Batch-3 hardcoded runtime values so legacy levels look the same.
 */

export const LIGHT_TYPES = Object.freeze([
  'point',
  'spot',
  'directional',
  'ambient',
  'hemisphere',
  'rectArea',
]);

export const LENSFLARE_PRESETS = Object.freeze({
  none: [],
  // Main glow + light ghosts. Texture falloff carries the soft look; keep ghosts small.
  soft: [
    {
      textureAssetId: 'tex_flare_main',
      color: '#ffffff',
      size: 150,
      distance: 0,
      opacity: 0.85,
      falloff: 0.7,
    },
    {
      textureAssetId: 'tex_flare_hex',
      color: '#aaccff',
      size: 28,
      distance: 0.42,
      opacity: 0.2,
      falloff: 0.85,
    },
    {
      textureAssetId: 'tex_flare_ring',
      color: '#ffddaa',
      size: 40,
      distance: 0.72,
      opacity: 0.14,
      falloff: 0.9,
    },
  ],
  bright: [
    { textureAssetId: 'tex_flare_main', color: '#ffffff', size: 280, distance: 0 },
    { textureAssetId: 'tex_flare_hex', color: '#ffffff', size: 40, distance: 0.25 },
    { textureAssetId: 'tex_flare_hex', color: '#aaccff', size: 70, distance: 0.55 },
    { textureAssetId: 'tex_flare_ring', color: '#ffeeaa', size: 120, distance: 0.85 },
  ],
});

/** Defaults that preserve pre-Batch-3 Point/Spot/Directional appearance. */
export const LIGHT_SHADOW_DEFAULTS = Object.freeze({
  shadowBias: -0.0005,
  shadowNormalBias: 0.04,
  shadowRadius: 2,
  shadowBlurSamples: 8,
  shadowCameraNear: 0.5,
  shadowCameraFar: 80,
  shadowCameraSize: 20, // directional ortho ±extent (meters)
});

export function normalizeLightType(raw) {
  const v = String(raw || 'point');
  const found = LIGHT_TYPES.find((t) => t.toLowerCase() === v.toLowerCase());
  return found || 'point';
}

/** Default distance-dim strength (legacy baked curve: full at 0 → ~30% at 1). */
export const LENSFLARE_DEFAULT_FALLOFF = 0.7;
export const LENSFLARE_DEFAULT_OPACITY = 1;
/** Stack spacing scale along the light→camera axis (1 = authored element distances). */
export const LENSFLARE_DEFAULT_SPREAD = 1;

export function normalizeLensflareSpread(raw) {
  const v = Number(raw);
  if (!Number.isFinite(v)) return LENSFLARE_DEFAULT_SPREAD;
  return Math.max(0, Math.min(3, v));
}

/**
 * Place an element along the flare axis after stack spread.
 * Spread 1 keeps authored distance; values are clamped to [0, 1].
 */
export function applyLensflareSpread(distance, spread = LENSFLARE_DEFAULT_SPREAD) {
  const d = clamp01(Number(distance) || 0);
  const s = Math.max(0, Number(spread) || 0);
  if (s <= 0) return 0;
  return Math.max(0, Math.min(1, d * s));
}

export function normalizeLensflareElements(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((el, i) => ({
    id: el?.id || `flare_${i}`,
    textureAssetId: el?.textureAssetId ? String(el.textureAssetId) : null,
    color: el?.color || '#ffffff',
    size: Number.isFinite(Number(el?.size)) ? Math.max(1, Number(el.size)) : 100,
    distance: clamp01(Number(el?.distance) || 0),
    // Per-element brightness (Three.js Lensflare has no opacity — applied as color scale).
    opacity: Number.isFinite(Number(el?.opacity))
      ? clamp01(Number(el.opacity))
      : LENSFLARE_DEFAULT_OPACITY,
    // How hard `distance` dims this element (0 = no dim, 1 = black at distance 1).
    falloff: Number.isFinite(Number(el?.falloff))
      ? clamp01(Number(el.falloff))
      : LENSFLARE_DEFAULT_FALLOFF,
    // Missing / undefined → enabled (legacy assets keep working).
    enabled: el?.enabled !== false,
  })).filter((el) => el.textureAssetId);
}

/** Elements that participate in the rendered flare stack. */
export function activeLensflareElements(raw) {
  return normalizeLensflareElements(raw).filter((el) => el.enabled);
}

/**
 * Multiplier for secondary flare brightness by axis distance × falloff.
 * Distance 0 stays full; with default falloff 0.7, distance 1 ≈ 30%.
 */
export function lensflareDistanceDim(distance, falloff = LENSFLARE_DEFAULT_FALLOFF) {
  const f = Number.isFinite(Number(falloff)) ? clamp01(Number(falloff)) : LENSFLARE_DEFAULT_FALLOFF;
  return 1 - clamp01(Number(distance) || 0) * f;
}

/** Combined color scale for a flare element (opacity × distance falloff). */
export function lensflareElementBrightness(el) {
  const opacity = Number.isFinite(Number(el?.opacity))
    ? clamp01(Number(el.opacity))
    : LENSFLARE_DEFAULT_OPACITY;
  return opacity * lensflareDistanceDim(el?.distance, el?.falloff);
}

export function createLensflareFromPreset(presetId = 'soft') {
  const list = LENSFLARE_PRESETS[presetId] || LENSFLARE_PRESETS.soft;
  return normalizeLensflareElements(list.map((el, i) => ({ ...el, id: `flare_${i}` })));
}

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function finiteOr(n, fallback) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

export class LightComponent extends Component {
  constructor(partial = {}) {
    const {
      id,
      enabled,
    } = partial;
    super({ id, type: LightComponent.componentType, enabled });
    Object.assign(this, normalizeLightFields(partial));
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      enabled: this.enabled,
      ...serializeLightFields(this),
    };
  }

  static fromJSON(data) {
    return new LightComponent(data || {});
  }
}

LightComponent.componentType = 'Light';

/** Normalize authorable light fields (additive; legacy JSON keeps prior look). */
export function normalizeLightFields(raw = {}) {
  const lightType = normalizeLightType(raw.lightType);
  const d = LIGHT_SHADOW_DEFAULTS;
  const supportsShadow = lightType === 'point' || lightType === 'spot' || lightType === 'directional';
  const supportsDecay = lightType === 'point' || lightType === 'spot';
  return {
    lightType,
    color: raw.color || '#ffffff',
    // Hemisphere sky uses `color`; ground is separate.
    groundColor: raw.groundColor || '#444444',
    intensity: finiteOr(raw.intensity, 1),
    range: finiteOr(raw.range, lightType === 'directional' || lightType === 'ambient' || lightType === 'hemisphere' ? 0 : 1000),
    // Point/Spot decay — Three default physical falloff used historically = 2.
    decay: supportsDecay ? finiteOr(raw.decay, 2) : finiteOr(raw.decay, 2),
    // Optional luminous power (lm). null = intensity is authoritative (legacy).
    power: raw.power == null || raw.power === '' ? null : Math.max(0, finiteOr(raw.power, 0)),
    castShadow: supportsShadow ? Boolean(raw.castShadow) : false,
    shadowMapSize: Math.max(256, Number(raw.shadowMapSize) || 1024),
    shadowBias: finiteOr(raw.shadowBias, d.shadowBias),
    shadowNormalBias: finiteOr(raw.shadowNormalBias, d.shadowNormalBias),
    shadowRadius: Math.max(0, finiteOr(raw.shadowRadius, d.shadowRadius)),
    shadowBlurSamples: Math.max(1, Math.round(finiteOr(raw.shadowBlurSamples, d.shadowBlurSamples))),
    shadowCameraNear: Math.max(0.01, finiteOr(raw.shadowCameraNear, supportsShadow && lightType !== 'directional' ? 0.2 : d.shadowCameraNear)),
    shadowCameraFar: Math.max(0.1, finiteOr(raw.shadowCameraFar, d.shadowCameraFar)),
    shadowCameraSize: Math.max(0.5, finiteOr(raw.shadowCameraSize, d.shadowCameraSize)),
    spotAngle: finiteOr(raw.spotAngle, 45),
    spotPenumbra: clamp01(finiteOr(raw.spotPenumbra, 0.25)),
    // Spot projection texture (asset id).
    spotMapId: raw.spotMapId || null,
    // Aim spot/directional at another actor; null = local -Y aim (legacy).
    targetActorId: raw.targetActorId || null,
    // RectArea size in editor units (100 eu = 1 m).
    width: Math.max(1, finiteOr(raw.width, 200)),
    height: Math.max(1, finiteOr(raw.height, 200)),
    // Lensflare (WebGL addon); empty = none.
    lensflareEnabled: Boolean(raw.lensflareEnabled),
    lensflarePreset: raw.lensflarePreset || 'soft',
    /** Optional Content Browser lensflare asset id (elements are still baked inline). */
    lensflareAssetId: raw.lensflareAssetId ? String(raw.lensflareAssetId) : null,
    lensflareElements: normalizeLensflareElements(raw.lensflareElements),
    /** Multiplies each element's distance along the flare axis (clamped after). */
    lensflareSpread: normalizeLensflareSpread(raw.lensflareSpread),
    // Opt-in Three.js light helper overlay (in addition to pick gizmos).
    showHelper: Boolean(raw.showHelper),
  };
}

export function serializeLightFields(comp) {
  const n = normalizeLightFields(comp);
  return {
    lightType: n.lightType,
    color: n.color,
    groundColor: n.groundColor,
    intensity: n.intensity,
    range: n.range,
    decay: n.decay,
    power: n.power,
    castShadow: n.castShadow,
    shadowMapSize: n.shadowMapSize,
    shadowBias: n.shadowBias,
    shadowNormalBias: n.shadowNormalBias,
    shadowRadius: n.shadowRadius,
    shadowBlurSamples: n.shadowBlurSamples,
    shadowCameraNear: n.shadowCameraNear,
    shadowCameraFar: n.shadowCameraFar,
    shadowCameraSize: n.shadowCameraSize,
    spotAngle: n.spotAngle,
    spotPenumbra: n.spotPenumbra,
    spotMapId: n.spotMapId,
    targetActorId: n.targetActorId,
    width: n.width,
    height: n.height,
    lensflareEnabled: n.lensflareEnabled,
    lensflarePreset: n.lensflarePreset,
    lensflareAssetId: n.lensflareAssetId,
    lensflareElements: n.lensflareElements,
    lensflareSpread: n.lensflareSpread,
    showHelper: n.showHelper,
  };
}

/** Snapshot authorable fields for scrub undo (excludes id/type/enabled). */
export function lightAuthorableSnapshot(comp) {
  return serializeLightFields(comp);
}
