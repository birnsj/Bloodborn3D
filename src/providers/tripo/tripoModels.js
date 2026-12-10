/** Model ids the Tripo controls offer. Aliases match `tripo models`. */

export const TRIPO_MODELS = [
  { id: 'P2', label: 'P2 (default)' },
  { id: 'H3.1', label: 'H3.1' },
  { id: 'P1', label: 'P1' },
  { id: 'H3.0', label: 'H3.0' },
];

export const DEFAULT_TRIPO_MODEL = 'P2';

/** Same standing height Meshy uses for character imports (meters). */
export const TRIPO_CHARACTER_HEIGHT_METERS = 1.75;

/**
 * Character facing bake to match Meshy (+Z front in Results). Tripo / Studio
 * Character exports often face ±X (AABB wider on Z); −90° Y turns that to ±Z.
 * Bump MESHY_FACING_YAW_VERSION when the formula changes so recover can migrate.
 */
export const TRIPO_CHARACTER_YAW_TO_MESHY = -Math.PI / 2;

/**
 * Sidecar version for the bake above.
 * v1–v8 history; v9 = +180°; v10 = −90° (X → Z, Meshy match).
 */
export const MESHY_FACING_YAW_VERSION = 10;

/** Yaw already baked into the GLB for each facing version (radians). */
export const TRIPO_CHARACTER_YAW_BY_VERSION = Object.freeze({
  1: Math.PI / 2,
  2: -Math.PI / 2,
  3: -Math.PI * 0.75,
  4: -Math.PI / 4,
  5: 0,
  6: -Math.PI / 4,
  7: -Math.PI / 2,
  8: 0,
  9: Math.PI,
  10: -Math.PI / 2,
});

/**
 * What each generation model actually accepts.
 * P1/P2 silently strip unsupported flags; we hide and drop them instead.
 */
export const TRIPO_MODEL_CAPABILITIES = Object.freeze({
  P2: Object.freeze({
    family: 'P',
    quad: true,
    smart_low_poly: false,
    generate_parts: false,
    geometry_quality: false,
    compress_geometry: false,
    faceLimitMin: 48,
    faceLimitMaxTri: 50000,
    faceLimitMaxQuad: 25000,
  }),
  P1: Object.freeze({
    family: 'P',
    quad: false,
    smart_low_poly: false,
    generate_parts: false,
    geometry_quality: false,
    compress_geometry: false,
    faceLimitMin: 50,
    faceLimitMaxTri: 20000,
    faceLimitMaxQuad: 20000,
  }),
  'H3.1': Object.freeze({
    family: 'H',
    quad: true,
    smart_low_poly: true,
    generate_parts: true,
    geometry_quality: true,
    compress_geometry: true,
    faceLimitMin: 500,
    faceLimitMaxTri: 2000000,
    faceLimitMaxQuad: 2000000,
  }),
  'H3.0': Object.freeze({
    family: 'H',
    quad: true,
    smart_low_poly: true,
    generate_parts: true,
    geometry_quality: true,
    compress_geometry: true,
    faceLimitMin: 500,
    faceLimitMaxTri: 2000000,
    faceLimitMaxQuad: 2000000,
  }),
});

export function tripoModelId(id) {
  const found = TRIPO_MODELS.find((model) => model.id === id);
  return found ? found.id : DEFAULT_TRIPO_MODEL;
}

export function tripoModelCapabilities(id) {
  const model = tripoModelId(id);
  return TRIPO_MODEL_CAPABILITIES[model] || TRIPO_MODEL_CAPABILITIES[DEFAULT_TRIPO_MODEL];
}

/** Clear or clamp form values this model cannot use. */
export function sanitizeTripoFormForModel(form = {}, modelId = DEFAULT_TRIPO_MODEL) {
  const caps = tripoModelCapabilities(modelId);
  const next = { ...form };
  if (!caps.quad && next.topology === 'quad') next.topology = 'triangle';
  if (!caps.smart_low_poly) next.smart_low_poly = false;
  if (!caps.generate_parts) next.generate_parts = false;
  if (!caps.geometry_quality) next.geometry_quality = 'standard';
  if (!caps.compress_geometry) next.compress_geometry = false;
  if (next.face_limit !== '' && next.face_limit != null) {
    const max = next.topology === 'quad' ? caps.faceLimitMaxQuad : caps.faceLimitMaxTri;
    const n = Number(next.face_limit);
    if (Number.isFinite(n)) {
      next.face_limit = Math.min(max, Math.max(caps.faceLimitMin, Math.round(n)));
    }
  }
  // Quads force FBX. Convert mode: keep format honest when the user picks quad.
  if (next.topology === 'quad' && next.format && String(next.format).toUpperCase() !== 'FBX') {
    next.format = 'FBX';
  }
  // Tripo convert rejects GLB — map to GLTF.
  if (String(next.format || '').toUpperCase() === 'GLB') next.format = 'GLTF';
  return next;
}
