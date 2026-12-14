/**
 * Per-emitter definition for Particle System schemaVersion 2.
 * Engine-neutral; no Three.js / React.
 */
import { createId } from '../core/ids.js';

export const EMITTER_SHAPES = Object.freeze(['point', 'cone', 'sphere', 'box', 'disc']);
export const SIMULATION_SPACES = Object.freeze(['local', 'world']);
export const BLEND_MODES = Object.freeze(['additive', 'normal', 'multiply']);

/** Emission directions for the editor dropdown (stored as XYZ). */
export const EMITTER_DIRECTION_PRESETS = Object.freeze([
  { id: 'float', label: 'Float in place', direction: Object.freeze({ x: 0, y: 0, z: 0 }) },
  { id: 'up', label: 'Up', direction: Object.freeze({ x: 0, y: 1, z: 0 }) },
  { id: 'down', label: 'Down', direction: Object.freeze({ x: 0, y: -1, z: 0 }) },
  { id: 'forward', label: 'Forward (−Z)', direction: Object.freeze({ x: 0, y: 0, z: -1 }) },
  { id: 'back', label: 'Back (+Z)', direction: Object.freeze({ x: 0, y: 0, z: 1 }) },
  { id: 'left', label: 'Left (−X)', direction: Object.freeze({ x: -1, y: 0, z: 0 }) },
  { id: 'right', label: 'Right (+X)', direction: Object.freeze({ x: 1, y: 0, z: 0 }) },
]);

const FLOAT_DIR_EPS = 1e-8;

export function isFloatInPlaceDirection(raw) {
  const x = Number(raw?.x) || 0;
  const y = Number(raw?.y) || 0;
  const z = Number(raw?.z) || 0;
  return (x * x + y * y + z * z) <= FLOAT_DIR_EPS;
}

/**
 * Map a stored direction vector to a preset id.
 * Zero vector → Float in place; otherwise nearest axis.
 */
export function directionPresetIdFromVector(raw) {
  if (isFloatInPlaceDirection(raw)) return 'float';
  const x = Number(raw?.x) || 0;
  const y = Number(raw?.y) || 0;
  const z = Number(raw?.z) || 0;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ay >= ax && ay >= az) return y < 0 ? 'down' : 'up';
  if (az >= ax) return z > 0 ? 'back' : 'forward';
  return x > 0 ? 'right' : 'left';
}

export function directionVectorFromPresetId(id) {
  const preset = EMITTER_DIRECTION_PRESETS.find((p) => p.id === id);
  return { ...(preset?.direction || { x: 0, y: 0, z: 0 }) };
}

function finite(n, fallback) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function colorHex(raw, fallback = '#ffffff') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const [, a, b, c] = s;
    return `#${a}${a}${b}${b}${c}${c}`.toLowerCase();
  }
  return fallback;
}

function vec3(raw, fallback = { x: 0, y: 1, z: 0 }) {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  return {
    x: finite(raw.x, fallback.x),
    y: finite(raw.y, fallback.y),
    z: finite(raw.z, fallback.z),
  };
}

/**
 * @param {unknown} raw
 * @param {'number'|'color'} valueKind
 */
export function normalizeCurveKeys(raw, valueKind = 'number', fallbackValue = 1) {
  const list = Array.isArray(raw) ? raw : null;
  if (!list || !list.length) {
    return valueKind === 'color'
      ? [
        { t: 0, value: colorHex(fallbackValue, '#ffffff') },
        { t: 1, value: colorHex(fallbackValue, '#ffffff') },
      ]
      : [
        { t: 0, value: finite(fallbackValue, 1) },
        { t: 1, value: finite(fallbackValue, 1) },
      ];
  }
  const keys = list
    .map((k) => {
      if (!k || typeof k !== 'object') return null;
      const t = clamp(finite(k.t, 0), 0, 1);
      const value = valueKind === 'color'
        ? colorHex(k.value, typeof fallbackValue === 'string' ? fallbackValue : '#ffffff')
        : finite(k.value, finite(fallbackValue, 1));
      return { t, value };
    })
    .filter(Boolean)
    .sort((a, b) => a.t - b.t);
  if (!keys.length) return normalizeCurveKeys(null, valueKind, fallbackValue);
  if (keys[0].t > 0) keys.unshift({ t: 0, value: keys[0].value });
  if (keys[keys.length - 1].t < 1) keys.push({ t: 1, value: keys[keys.length - 1].value });
  return keys;
}

export function normalizeFlipbook(raw = {}) {
  const columns = clamp(Math.round(finite(raw?.columns, 1)), 1, 64);
  const rows = clamp(Math.round(finite(raw?.rows, 1)), 1, 64);
  const frameCount = clamp(
    Math.round(finite(raw?.frameCount, columns * rows)),
    1,
    columns * rows,
  );
  return {
    columns,
    rows,
    fps: clamp(finite(raw?.fps, 0), 0, 120),
    startFrame: clamp(Math.round(finite(raw?.startFrame, 0)), 0, Math.max(0, frameCount - 1)),
    frameCount,
    loop: raw?.loop !== false,
  };
}

/**
 * Build a V2 emitter from a flat V1 particle system document (top-level scalars).
 */
export function emitterFromV1Flat(raw = {}) {
  const lifetime = clamp(finite(raw.lifetime, 1.5), 0.05, 30);
  const lifetimeRandom = clamp(finite(raw.lifetimeRandom, 0.35), 0, 1);
  const speed = clamp(finite(raw.speed, 1.2), 0, 50);
  const speedRandom = clamp(finite(raw.speedRandom, 0.4), 0, 1);
  const startSize = clamp(finite(raw.startSize, 0.12), 0.001, 10);
  const endSize = clamp(finite(raw.endSize, 0.02), 0, 10);
  const startColor = colorHex(raw.startColor, '#ffe9a8');
  const endColor = colorHex(raw.endColor, '#ff6a00');
  const startOpacity = clamp(finite(raw.startOpacity, 1), 0, 1);
  const endOpacity = clamp(finite(raw.endOpacity, 0), 0, 1);

  return normalizeParticleEmitterDefinition({
    id: 'em_main',
    name: 'Emitter',
    enabled: true,
    maxParticles: clamp(Math.round(finite(raw.maxParticles, 256)), 1, 4096),
    emissionRate: clamp(finite(raw.emissionRate, 40), 0, 2000),
    duration: clamp(finite(raw.duration, 0), 0, 600),
    burstCount: clamp(Math.round(finite(raw.burstCount, 0)), 0, 4096),
    burstInterval: 0,
    emitStart: 0,
    emitEnd: 0,
    shape: 'cone',
    shapeRadius: 0,
    shapeSize: { x: 0, y: 0, z: 0 },
    shapeEmitFromVolume: false,
    direction: { x: 0, y: 1, z: 0 },
    spread: clamp(finite(raw.spread, 25), 0, 180),
    speedMin: Math.max(0, speed * (1 - speedRandom * 0.5)),
    speedMax: speed * (1 + speedRandom * 0.5),
    gravity: clamp(finite(raw.gravity, -0.4), -50, 50),
    drag: clamp(finite(raw.drag, 0.15), 0, 5),
    turbulence: 0,
    turbulenceFrequency: 1,
    startRotation: 0,
    startRotationRandom: 0,
    angularVelocityMin: 0,
    angularVelocityMax: 0,
    lifetimeMin: Math.max(0.05, lifetime * (1 - lifetimeRandom * 0.5)),
    lifetimeMax: lifetime * (1 + lifetimeRandom * 0.5),
    blending: BLEND_MODES.includes(raw.blending) ? raw.blending : 'additive',
    textureAssetId: raw.textureAssetId || null,
    flipbook: { columns: 1, rows: 1, fps: 0, startFrame: 0, frameCount: 1, loop: true },
    sizeMin: startSize,
    sizeMax: startSize,
    sizeOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: startSize > 0 ? endSize / startSize : 0 },
    ],
    colorOverLife: [
      { t: 0, value: startColor },
      { t: 1, value: endColor },
    ],
    opacityOverLife: [
      { t: 0, value: startOpacity },
      { t: 1, value: endOpacity },
    ],
    velocityOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: 1 },
    ],
    simulationSpace: 'local',
    parameterLocks: [],
    sizeAttenuation: raw.sizeAttenuation !== false,
    depthWrite: raw.depthWrite === true,
  });
}

export function createParticleEmitterDefinition(partial = {}) {
  return normalizeParticleEmitterDefinition({
    id: partial.id || createId('em'),
    name: partial.name || 'Emitter',
    ...partial,
  });
}

export function normalizeParticleEmitterDefinition(raw = {}) {
  const shape = EMITTER_SHAPES.includes(raw.shape) ? raw.shape : 'cone';
  const simulationSpace = SIMULATION_SPACES.includes(raw.simulationSpace)
    ? raw.simulationSpace
    : 'local';
  const blending = BLEND_MODES.includes(raw.blending) ? raw.blending : 'additive';
  const textureAssetId = raw.textureAssetId == null || raw.textureAssetId === ''
    ? null
    : String(raw.textureAssetId);

  const speedMin = clamp(finite(raw.speedMin, finite(raw.speed, 1.2)), 0, 50);
  const speedMax = clamp(finite(raw.speedMax, speedMin), speedMin, 50);
  const lifetimeMin = clamp(finite(raw.lifetimeMin, finite(raw.lifetime, 1.5)), 0.05, 30);
  const lifetimeMax = clamp(finite(raw.lifetimeMax, lifetimeMin), lifetimeMin, 30);
  const sizeMin = clamp(finite(raw.sizeMin, finite(raw.startSize, 0.12)), 0.001, 10);
  const sizeMax = clamp(finite(raw.sizeMax, sizeMin), sizeMin, 10);

  const locks = Array.isArray(raw.parameterLocks)
    ? [...new Set(raw.parameterLocks.map((s) => String(s || '').trim()).filter(Boolean))]
    : [];

  return {
    id: String(raw.id || createId('em')),
    name: String(raw.name || 'Emitter'),
    enabled: raw.enabled !== false,
    maxParticles: clamp(Math.round(finite(raw.maxParticles, 256)), 1, 4096),
    emissionRate: clamp(finite(raw.emissionRate, 40), 0, 2000),
    duration: clamp(finite(raw.duration, 0), 0, 600),
    burstCount: clamp(Math.round(finite(raw.burstCount, 0)), 0, 4096),
    burstInterval: clamp(finite(raw.burstInterval, 0), 0, 60),
    emitStart: clamp(finite(raw.emitStart, 0), 0, 600),
    emitEnd: clamp(finite(raw.emitEnd, 0), 0, 600),
    shape,
    shapeRadius: clamp(finite(raw.shapeRadius, 0), 0, 100),
    shapeSize: vec3(raw.shapeSize, { x: 0, y: 0, z: 0 }),
    shapeEmitFromVolume: raw.shapeEmitFromVolume === true,
    direction: vec3(raw.direction, { x: 0, y: 1, z: 0 }),
    spread: clamp(finite(raw.spread, 25), 0, 180),
    speedMin,
    speedMax,
    gravity: clamp(finite(raw.gravity, -0.4), -50, 50),
    drag: clamp(finite(raw.drag, 0.15), 0, 5),
    turbulence: clamp(finite(raw.turbulence, 0), 0, 50),
    turbulenceFrequency: clamp(finite(raw.turbulenceFrequency, 1), 0.01, 60),
    startRotation: clamp(finite(raw.startRotation, 0), -Math.PI * 4, Math.PI * 4),
    startRotationRandom: clamp(finite(raw.startRotationRandom, 0), 0, Math.PI * 2),
    angularVelocityMin: clamp(finite(raw.angularVelocityMin, 0), -50, 50),
    angularVelocityMax: clamp(finite(raw.angularVelocityMax, 0), -50, 50),
    lifetimeMin,
    lifetimeMax,
    blending,
    textureAssetId,
    flipbook: normalizeFlipbook(raw.flipbook),
    sizeMin,
    sizeMax,
    sizeOverLife: normalizeCurveKeys(raw.sizeOverLife, 'number', 1),
    colorOverLife: normalizeCurveKeys(
      raw.colorOverLife,
      'color',
      colorHex(raw.startColor, '#ffe9a8'),
    ),
    opacityOverLife: normalizeCurveKeys(
      raw.opacityOverLife,
      'number',
      clamp(finite(raw.startOpacity, 1), 0, 1),
    ),
    velocityOverLife: normalizeCurveKeys(raw.velocityOverLife, 'number', 1),
    simulationSpace,
    parameterLocks: locks,
    sizeAttenuation: raw.sizeAttenuation !== false,
    depthWrite: raw.depthWrite === true,
  };
}

/** Evaluate a piecewise-linear number curve at t in [0,1]. */
export function evalNumberCurve(keys, t) {
  const list = normalizeCurveKeys(keys, 'number', 1);
  const u = clamp(finite(t, 0), 0, 1);
  if (list.length === 1) return finite(list[0].value, 1);
  for (let i = 0; i < list.length - 1; i += 1) {
    const a = list[i];
    const b = list[i + 1];
    if (u <= b.t || i === list.length - 2) {
      const span = Math.max(1e-6, b.t - a.t);
      const k = clamp((u - a.t) / span, 0, 1);
      return a.value + (b.value - a.value) * k;
    }
  }
  return finite(list[list.length - 1].value, 1);
}

/** Evaluate a color curve; returns [r,g,b] in 0..1. */
export function evalColorCurve(keys, t) {
  const list = normalizeCurveKeys(keys, 'color', '#ffffff');
  const u = clamp(finite(t, 0), 0, 1);
  const hexToRgb = (hex) => {
    const h = String(hex || '#ffffff').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = Number.parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(n)) return [1, 1, 1];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  if (list.length === 1) return hexToRgb(list[0].value);
  for (let i = 0; i < list.length - 1; i += 1) {
    const a = list[i];
    const b = list[i + 1];
    if (u <= b.t || i === list.length - 2) {
      const span = Math.max(1e-6, b.t - a.t);
      const k = clamp((u - a.t) / span, 0, 1);
      const ca = hexToRgb(a.value);
      const cb = hexToRgb(b.value);
      return [
        ca[0] + (cb[0] - ca[0]) * k,
        ca[1] + (cb[1] - ca[1]) * k,
        ca[2] + (cb[2] - ca[2]) * k,
      ];
    }
  }
  return hexToRgb(list[list.length - 1].value);
}

/**
 * Flipbook UV rect for a frame index (engine-neutral).
 * @returns {{ u0: number, v0: number, u1: number, v1: number, frame: number }}
 */
export function flipbookUvRect(flipbook, ageSeconds) {
  const fb = normalizeFlipbook(flipbook);
  const total = Math.max(1, fb.frameCount);
  let frame = fb.startFrame;
  if (fb.fps > 0 && total > 1) {
    const advanced = Math.floor(ageSeconds * fb.fps);
    if (fb.loop) frame = fb.startFrame + (advanced % total);
    else frame = Math.min(fb.startFrame + total - 1, fb.startFrame + advanced);
  }
  frame = ((frame % (fb.columns * fb.rows)) + (fb.columns * fb.rows)) % (fb.columns * fb.rows);
  const col = frame % fb.columns;
  const row = Math.floor(frame / fb.columns) % fb.rows;
  const uSize = 1 / fb.columns;
  const vSize = 1 / fb.rows;
  // v0 at top of cell in OpenGL (row 0 = top of atlas)
  const u0 = col * uSize;
  const v1 = 1 - row * vSize;
  const v0 = v1 - vSize;
  return { u0, v0, u1: u0 + uSize, v1, frame };
}
