import { createId } from '../core/ids.js';

/** Engine-neutral named particle system (Content Browser asset). */
export const PARTICLE_SYSTEM_SCHEMA_VERSION = 1;

const BLEND_MODES = new Set(['additive', 'normal', 'multiply']);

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

/**
 * @typedef {{
 *   schemaVersion: number,
 *   type: 'particleSystem',
 *   id: string,
 *   name: string,
 *   maxParticles: number,
 *   emissionRate: number,
 *   duration: number,
 *   burstCount: number,
 *   lifetime: number,
 *   lifetimeRandom: number,
 *   startSize: number,
 *   endSize: number,
 *   startColor: string,
 *   endColor: string,
 *   startOpacity: number,
 *   endOpacity: number,
 *   speed: number,
 *   speedRandom: number,
 *   spread: number,
 *   gravity: number,
 *   drag: number,
 *   blending: 'additive' | 'normal' | 'multiply',
 *   textureAssetId: string | null,
 *   sizeAttenuation: boolean,
 *   depthWrite: boolean,
 *   createdAt: number,
 *   updatedAt: number,
 * }} ParticleSystemDefinition
 */

export function createParticleSystemDefinition(partial = {}) {
  const now = Date.now();
  return normalizeParticleSystemDefinition({
    schemaVersion: PARTICLE_SYSTEM_SCHEMA_VERSION,
    type: 'particleSystem',
    id: partial.id || createId('fx'),
    name: partial.name || 'New Particle System',
    createdAt: partial.createdAt || now,
    updatedAt: partial.updatedAt || now,
    ...partial,
  });
}

export function normalizeParticleSystemDefinition(raw = {}) {
  const now = Date.now();
  const id = String(raw.id || createId('fx'));
  const blending = BLEND_MODES.has(raw.blending) ? raw.blending : 'additive';
  const textureAssetId = raw.textureAssetId == null || raw.textureAssetId === ''
    ? null
    : String(raw.textureAssetId);
  return {
    schemaVersion: PARTICLE_SYSTEM_SCHEMA_VERSION,
    type: 'particleSystem',
    id,
    name: String(raw.name || id || 'Particle System'),
    maxParticles: clamp(Math.round(finite(raw.maxParticles, 256)), 1, 4096),
    emissionRate: clamp(finite(raw.emissionRate, 40), 0, 2000),
    duration: clamp(finite(raw.duration, 0), 0, 600),
    burstCount: clamp(Math.round(finite(raw.burstCount, 0)), 0, 4096),
    lifetime: clamp(finite(raw.lifetime, 1.5), 0.05, 30),
    lifetimeRandom: clamp(finite(raw.lifetimeRandom, 0.35), 0, 1),
    startSize: clamp(finite(raw.startSize, 0.12), 0.001, 10),
    endSize: clamp(finite(raw.endSize, 0.02), 0, 10),
    startColor: colorHex(raw.startColor, '#ffe9a8'),
    endColor: colorHex(raw.endColor, '#ff6a00'),
    startOpacity: clamp(finite(raw.startOpacity, 1), 0, 1),
    endOpacity: clamp(finite(raw.endOpacity, 0), 0, 1),
    speed: clamp(finite(raw.speed, 1.2), 0, 50),
    speedRandom: clamp(finite(raw.speedRandom, 0.4), 0, 1),
    spread: clamp(finite(raw.spread, 25), 0, 180),
    gravity: clamp(finite(raw.gravity, -0.4), -50, 50),
    drag: clamp(finite(raw.drag, 0.15), 0, 5),
    blending,
    textureAssetId,
    sizeAttenuation: raw.sizeAttenuation !== false,
    depthWrite: raw.depthWrite === true,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

export function particleSystemRegistryMeta(definition) {
  const def = normalizeParticleSystemDefinition(definition || {});
  return {
    maxParticles: def.maxParticles,
    emissionRate: def.emissionRate,
    blending: def.blending,
    previewColor: def.startColor,
    ...(def.textureAssetId ? { textureAssetId: def.textureAssetId } : {}),
  };
}

export function particleSystemDefinitionForDuplicate(source) {
  const def = normalizeParticleSystemDefinition(source || {});
  const {
    id: _id,
    createdAt: _c,
    updatedAt: _u,
    ...rest
  } = def;
  return {
    ...rest,
    name: `${def.name} Copy`,
  };
}

export function particleSystemDraftFingerprint(def) {
  if (!def) return '';
  const n = normalizeParticleSystemDefinition(def);
  const {
    id: _id,
    createdAt: _c,
    updatedAt: _u,
    schemaVersion: _s,
    type: _t,
    ...rest
  } = n;
  return JSON.stringify(rest);
}

export function isParticleSystemDraftDirty(baseline, draft) {
  return particleSystemDraftFingerprint(baseline) !== particleSystemDraftFingerprint(draft);
}
