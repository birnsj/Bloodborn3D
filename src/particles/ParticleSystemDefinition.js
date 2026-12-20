import { createId } from '../core/ids.js';
import {
  createParticleEmitterDefinition,
  emitterFromV1Flat,
  normalizeParticleEmitterDefinition,
} from './particleEmitterDefinition.js';

/** Engine-neutral named particle system (Content Browser asset). */
export const PARTICLE_SYSTEM_SCHEMA_VERSION = 2;

function finite(n, fallback) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function isV1Flat(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (Array.isArray(raw.emitters) && raw.emitters.length > 0) return false;
  // Flat V1 used top-level emissionRate / startColor without emitters[].
  return raw.emissionRate != null
    || raw.startColor != null
    || raw.maxParticles != null
    || raw.burstCount != null
    || Number(raw.schemaVersion) === 1;
}

/**
 * @typedef {import('./particleEmitterDefinition.js').normalizeParticleEmitterDefinition extends Function
 *   ? ReturnType<typeof normalizeParticleEmitterDefinition>
 *   : object} ParticleEmitterDefinition
 */

/**
 * @typedef {{
 *   schemaVersion: number,
 *   type: 'particleSystem',
 *   id: string,
 *   name: string,
 *   seed: number,
 *   category: string,
 *   description: string,
 *   tags: string[],
 *   emitters: object[],
 *   createdAt: number,
 *   updatedAt: number,
 * }} ParticleSystemDefinition
 */

export function createParticleSystemDefinition(partial = {}) {
  const now = Date.now();
  const base = {
    schemaVersion: PARTICLE_SYSTEM_SCHEMA_VERSION,
    type: 'particleSystem',
    id: partial.id || createId('fx'),
    name: partial.name || 'New Particle System',
    createdAt: partial.createdAt || now,
    updatedAt: partial.updatedAt || now,
    ...partial,
  };
  // Convenience: allow V1-style create({ emissionRate, ... }) without emitters[].
  if (!Array.isArray(base.emitters) || !base.emitters.length) {
    if (isV1Flat(partial) || partial.emissionRate != null || partial.startColor != null) {
      base.emitters = [emitterFromV1Flat(partial)];
    }
  }
  return normalizeParticleSystemDefinition(base);
}

export function normalizeParticleSystemDefinition(raw = {}) {
  const now = Date.now();
  const id = String(raw.id || createId('fx'));
  let emitters;
  if (Array.isArray(raw.emitters) && raw.emitters.length > 0) {
    emitters = raw.emitters.map((em, i) => normalizeParticleEmitterDefinition({
      ...em,
      id: em?.id || `em_${i}`,
    }));
  } else if (isV1Flat(raw) || raw.schemaVersion === 1) {
    emitters = [emitterFromV1Flat(raw)];
  } else {
    emitters = [createParticleEmitterDefinition({ id: 'em_main', name: 'Emitter' })];
  }

  // Cap total emitters for sanity (quality presets may clamp further at runtime).
  emitters = emitters.slice(0, 16);

  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.map((t) => String(t || '').trim()).filter(Boolean))]
    : [];

  return {
    schemaVersion: PARTICLE_SYSTEM_SCHEMA_VERSION,
    type: 'particleSystem',
    id,
    name: String(raw.name || id || 'Particle System'),
    seed: clamp(Math.round(finite(raw.seed, 0)), 0, 2147483647),
    category: String(raw.category || ''),
    description: String(raw.description || ''),
    tags,
    emitters,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

export function particleSystemRegistryMeta(definition) {
  const def = normalizeParticleSystemDefinition(definition || {});
  const primary = def.emitters.find((e) => e.enabled) || def.emitters[0];
  const textureIds = [...new Set(
    def.emitters.map((e) => e.textureAssetId).filter(Boolean),
  )];
  const usesFlipbook = def.emitters.some((e) => {
    const fb = e.flipbook;
    return Boolean(fb && (fb.columns > 1 || fb.rows > 1 || fb.frameCount > 1));
  });
  return {
    maxParticles: def.emitters.reduce((sum, e) => sum + (e.enabled ? e.maxParticles : 0), 0),
    emissionRate: primary?.emissionRate ?? 0,
    blending: primary?.blending ?? 'additive',
    previewColor: primary?.colorOverLife?.[0]?.value ?? '#ffffff',
    category: def.category || undefined,
    description: def.description || undefined,
    tags: def.tags?.length ? def.tags : undefined,
    emitterCount: def.emitters.length,
    ...(textureIds[0] ? { textureAssetId: textureIds[0] } : {}),
    ...(textureIds.length > 1 ? { textureAssetIds: textureIds } : {}),
    ...(usesFlipbook ? { flipbook: true } : {}),
  };
}

/** Authoritative on-disk shape: drop derived V1 convenience mirrors. */
export function particleDefinitionForDisk(definition) {
  const def = normalizeParticleSystemDefinition(definition || {});
  return {
    schemaVersion: def.schemaVersion,
    type: def.type,
    id: def.id,
    name: def.name,
    seed: def.seed,
    category: def.category,
    description: def.description,
    tags: def.tags,
    emitters: def.emitters,
    createdAt: def.createdAt,
    updatedAt: def.updatedAt,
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
    emitters: def.emitters.map((em) => ({
      ...em,
      id: createId('em'),
    })),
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

/** All texture asset ids referenced by an effect (every emitter). */
export function particleSystemTextureIds(definition) {
  const def = normalizeParticleSystemDefinition(definition || {});
  return [...new Set(def.emitters.map((e) => e.textureAssetId).filter(Boolean))];
}

export {
  createParticleEmitterDefinition,
  normalizeParticleEmitterDefinition,
  emitterFromV1Flat,
} from './particleEmitterDefinition.js';
