/**
 * Assemble a Visual FX draft from imported OpenArt particle textures.
 * Pure. Keeps the current particle id. Does not save.
 */
import { createId } from '../core/ids.js';
import {
  createParticleEmitterDefinition,
  normalizeParticleEmitterDefinition,
} from './particleEmitterDefinition.js';
import { normalizeParticleSystemDefinition } from './ParticleSystemDefinition.js';
import { normalizeOpenArtFlipbookSheet } from './particleOpenArtJobs.js';

function hexColor(raw, fallback = '#ffffff') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return fallback;
}

/** Random on uses white so the generated picture keeps its own colour. */
function emitterTint(random, color) {
  if (random === false) return hexColor(color, '#ffffff');
  return '#ffffff';
}

function colorKeys(hex) {
  return [
    { t: 0, value: hex },
    { t: 1, value: hex },
  ];
}

function nameFromHint(hint, fallback) {
  const text = String(hint || '').trim().replace(/\s+/g, ' ');
  if (!text) return fallback;
  return text.length > 42 ? `${text.slice(0, 41)}…` : text;
}

function sprayEmitter({
  textureAssetId,
  loop,
  color,
  colorRandom,
  sheet = null,
}) {
  const tint = emitterTint(colorRandom, color);
  const looping = loop !== false;
  const stills = sheet && Number(sheet.columns) > 0 && Number(sheet.rows) > 0
    && (Number(sheet.columns) * Number(sheet.rows) > 1)
    ? {
      columns: sheet.columns,
      rows: sheet.rows,
      fps: 0,
      startFrame: 0,
      frameCount: sheet.frameCount || (sheet.columns * sheet.rows),
      loop: true,
    }
    : { columns: 1, rows: 1, fps: 0, startFrame: 0, frameCount: 1, loop: true };
  return normalizeParticleEmitterDefinition({
    id: createId('em'),
    name: 'Emitter',
    enabled: true,
    maxParticles: 80,
    emissionRate: looping ? 36 : 0,
    duration: looping ? 0 : 0.45,
    burstCount: looping ? 0 : 28,
    burstInterval: 0,
    shape: 'cone',
    shapeRadius: 0.12,
    direction: { x: 0, y: 1, z: 0 },
    spread: 28,
    speedMin: 0.35,
    speedMax: 1.1,
    gravity: 0.15,
    drag: 0.2,
    turbulence: 0.2,
    lifetimeMin: 0.7,
    lifetimeMax: 1.4,
    blending: 'additive',
    textureAssetId,
    flipbook: stills,
    sizeMin: 0.12,
    sizeMax: 0.22,
    sizeOverLife: [
      { t: 0, value: 0.7 },
      { t: 0.35, value: 1 },
      { t: 1, value: 0.2 },
    ],
    colorOverLife: colorKeys(tint),
    opacityOverLife: [
      { t: 0, value: 1 },
      { t: 0.7, value: 0.7 },
      { t: 1, value: 0 },
    ],
    velocityOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: 0.55 },
    ],
    simulationSpace: 'local',
    sizeAttenuation: true,
    depthWrite: false,
  });
}

/** Stationary Fire Ball-style playback: one particle on the requested grid. */
function flipbookEmitter({
  textureAssetId,
  loop,
  color,
  colorRandom,
  sheet,
}) {
  const tint = emitterTint(colorRandom, color);
  return createParticleEmitterDefinition({
    id: createId('em'),
    name: 'Flipbook',
    enabled: true,
    maxParticles: 1,
    emissionRate: 20,
    duration: 0,
    burstCount: 1,
    burstInterval: 0,
    shape: 'point',
    shapeRadius: 0,
    direction: { x: 0, y: 0, z: 0 },
    spread: 0,
    speedMin: 0,
    speedMax: 0,
    gravity: 0,
    drag: 0,
    turbulence: 0,
    angularVelocityMin: 0,
    angularVelocityMax: 0,
    lifetimeMin: 30,
    lifetimeMax: 30,
    blending: 'additive',
    textureAssetId,
    flipbook: {
      columns: sheet.columns,
      rows: sheet.rows,
      fps: sheet.fps,
      startFrame: 0,
      frameCount: sheet.frameCount,
      loop: loop !== false,
    },
    sizeMin: 1.63,
    sizeMax: 1.63,
    sizeOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: 1 },
    ],
    colorOverLife: colorKeys(tint),
    opacityOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: 1 },
    ],
    velocityOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: 1 },
    ],
    simulationSpace: 'local',
    sizeAttenuation: true,
    depthWrite: false,
  });
}

/**
 * @param {{
 *   draft: object,
 *   hint?: string,
 *   includeEmitters?: boolean,
 *   includeFlipbooks?: boolean,
 *   emitterLoop?: boolean,
 *   flipbookLoop?: boolean,
 *   emitterColor?: string,
 *   flipbookColor?: string,
 *   emitterColorRandom?: boolean,
 *   flipbookColorRandom?: boolean,
 *   spriteTextureId?: string|null,
 *   flipbookTextureId?: string|null,
 *   flipbookColumns?: number,
 *   flipbookRows?: number,
 *   flipbookFps?: number,
 * }} opts
 */
export function assembleOpenArtParticleDefinition({
  draft,
  hint = '',
  includeEmitters = true,
  includeFlipbooks = false,
  emitterLoop = true,
  flipbookLoop = true,
  emitterColor = '#ffffff',
  flipbookColor = '#ffffff',
  emitterColorRandom = true,
  flipbookColorRandom = true,
  spriteTextureId = null,
  spriteSheet = null,
  flipbookTextureId = null,
  flipbookColumns,
  flipbookRows,
  flipbookFps,
  flipbookFrameCount,
} = {}) {
  if (!draft) throw new Error('Open a particle draft first');
  if (!includeEmitters && !includeFlipbooks) {
    throw new Error('Check Emitter or Flipbook.');
  }
  if (includeEmitters && includeFlipbooks) {
    throw new Error('Choose Emitter or Flipbook.');
  }
  if (includeEmitters && !spriteTextureId) {
    throw new Error('Emitter sprite texture is missing');
  }
  if (includeFlipbooks && !flipbookTextureId) {
    throw new Error('Flipbook texture is missing');
  }

  const emitters = [];
  if (includeEmitters) {
    emitters.push(sprayEmitter({
      textureAssetId: spriteTextureId,
      loop: emitterLoop,
      color: emitterColor,
      colorRandom: emitterColorRandom,
      sheet: spriteSheet,
    }));
  }
  if (includeFlipbooks) {
    emitters.push(flipbookEmitter({
      textureAssetId: flipbookTextureId,
      loop: flipbookLoop,
      color: flipbookColor,
      colorRandom: flipbookColorRandom,
      sheet: normalizeOpenArtFlipbookSheet({
        columns: flipbookColumns,
        rows: flipbookRows,
        fps: flipbookFps,
        frameCount: flipbookFrameCount,
      }),
    }));
  }

  const tags = new Set([...(draft.tags || []), 'openart']);
  if (includeFlipbooks) tags.add('flipbook');

  return normalizeParticleSystemDefinition({
    ...draft,
    id: draft.id,
    name: draft.name || nameFromHint(hint, 'OpenArt Particle'),
    description: draft.description || `OpenArt: ${String(hint || '').trim()}`,
    tags: [...tags],
    emitters,
    createdAt: draft.createdAt,
  });
}

/** True when this emitter plays a sprite sheet rather than a spray. */
export function emitterIsFlipbook(em) {
  const fb = em?.flipbook;
  if (!fb) return false;
  const multi = (fb.columns || 1) > 1 || (fb.rows || 1) > 1 || (fb.frameCount || 1) > 1;
  if (!multi) return false;
  if ((Number(fb.fps) || 0) > 0) return true;
  return (Number(em.speedMax) || 0) === 0 && (Number(em.maxParticles) || 0) <= 1;
}
