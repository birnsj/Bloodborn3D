/**
 * Offline random particle composer — builds V2 multi-emitter effects from
 * available particle textures / shapes / curves. No network, no spend.
 * A sprite-sheet texture gets its grid as the emitter flipbook; on a stills sheet each emitter
 * shows one randomly chosen still.
 */
import { createId } from '../core/ids.js';
import { isStillsSpriteSheet, normalizeSpriteSheet } from '../assets/spriteSheet.js';
import { normalizeParticleEmitterDefinition } from './particleEmitterDefinition.js';
import { normalizeParticleSystemDefinition } from './ParticleSystemDefinition.js';
import { flipbookFromSpriteSheet } from './particleSpriteSheet.js';

const FALLBACK_TEXTURES = Object.freeze([
  'tex_particle_smoke_01',
  'tex_particle_fire_01',
  'tex_particle_flame_01',
  'tex_particle_spark_01',
  'tex_particle_circle_01',
  'tex_particle_magic_01',
  'tex_particle_star_01',
  'tex_particle_light_01',
]);

const CATEGORIES = Object.freeze([
  'Fire',
  'Smoke and Gas',
  'Combat',
  'Magic',
  'Environment',
]);

const NAME_ADJECTIVES = Object.freeze([
  'Wild', 'Soft', 'Heavy', 'Bright', 'Dark', 'Swift', 'Slow', 'Dense', 'Thin',
  'Golden', 'Ashen', 'Violet', 'Crimson', 'Pale', 'Roaring', 'Quiet',
]);

const NAME_NOUNS = Object.freeze([
  'Embers', 'Mist', 'Sparks', 'Plume', 'Burst', 'Aura', 'Trail', 'Cloud',
  'Flare', 'Drift', 'Spray', 'Swirl', 'Pulse', 'Bloom', 'Wisp',
]);

function mulberry32(seed) {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, list) {
  if (!list?.length) return null;
  return list[Math.floor(rng() * list.length) % list.length];
}

function pickN(rng, list, n) {
  const copy = [...list];
  const out = [];
  while (out.length < n && copy.length) {
    const i = Math.floor(rng() * copy.length) % copy.length;
    out.push(copy.splice(i, 1)[0]);
  }
  return out;
}

function between(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

function round(n, digits = 3) {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

function hexFromRgb(r, g, b) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function tintPalette(rng, family) {
  switch (family) {
    case 'Fire':
      return [
        hexFromRgb(255, 240 + rng() * 15, 180 + rng() * 40),
        hexFromRgb(255, 100 + rng() * 80, 20 + rng() * 40),
        hexFromRgb(40 + rng() * 40, 8, 0),
      ];
    case 'Smoke and Gas': {
      if (rng() < 0.35) {
        return [
          hexFromRgb(120 + rng() * 80, 220 + rng() * 30, 80 + rng() * 60),
          hexFromRgb(40 + rng() * 40, 120 + rng() * 40, 20 + rng() * 30),
          hexFromRgb(10, 30 + rng() * 20, 8),
        ];
      }
      const g = 40 + rng() * 140;
      return [hexFromRgb(g + 40, g + 40, g + 40), hexFromRgb(g, g, g), hexFromRgb(g * 0.4, g * 0.4, g * 0.4)];
    }
    case 'Combat':
      return [
        hexFromRgb(255, 250, 220),
        hexFromRgb(255, 180 + rng() * 40, 60 + rng() * 40),
        hexFromRgb(180 + rng() * 40, 40, 20),
      ];
    case 'Magic':
      return [
        hexFromRgb(230 + rng() * 25, 220 + rng() * 35, 255),
        hexFromRgb(100 + rng() * 80, 60 + rng() * 80, 200 + rng() * 55),
        hexFromRgb(20, 10, 60 + rng() * 40),
      ];
    case 'Environment':
    default:
      return [
        hexFromRgb(220 + rng() * 35, 235 + rng() * 20, 255),
        hexFromRgb(140 + rng() * 60, 170 + rng() * 50, 200 + rng() * 40),
        hexFromRgb(80, 100, 120),
      ];
  }
}

function texturePool(allIds, prefixes) {
  const ids = allIds.filter((id) => prefixes.some((p) => id.includes(p)));
  return ids.length ? ids : allIds;
}

function inferFamily(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  if (!p.trim()) return null;
  if (/\b(fire|flame|ember|lava|forge|torch|candle|bonfire|phoenix)\b/.test(p)) return 'Fire';
  if (/\b(smoke|gas|steam|mist|fog|exhaust|vapor|poison|acid)\b/.test(p)) return 'Smoke and Gas';
  if (/\b(blood|spark|slash|muzzle|explosion|impact|bullet|grenade|sword|shield|rocket)\b/.test(p)) return 'Combat';
  if (/\b(magic|arcane|holy|portal|heal|enchant|necro|teleport|ice|electric|aura)\b/.test(p)) return 'Magic';
  if (/\b(rain|snow|dust|leaf|sand|water|bubble|confetti|blossom|lightning|ash|firefly)\b/.test(p)) {
    return 'Environment';
  }
  return null;
}

function familyTexturePrefixes(family) {
  switch (family) {
    case 'Fire':
      return ['flame', 'fire', 'spark', 'scorch', 'flare', 'light', 'smoke'];
    case 'Smoke and Gas':
      return ['smoke', 'circle', 'window', 'dirt'];
    case 'Combat':
      return ['spark', 'muzzle', 'slash', 'dirt', 'scratch', 'trace', 'smoke', 'light', 'fire', 'random_selection'];
    case 'Magic':
      return ['magic', 'star', 'twirl', 'symbol', 'light', 'flare', 'circle', 'trace', 'floaty', 'random_selection'];
    case 'Environment':
      return ['circle', 'dirt', 'smoke', 'window', 'scratch', 'light', 'star', 'floaty'];
    default:
      return ['smoke', 'fire', 'flame', 'spark', 'circle', 'magic', 'star', 'light'];
  }
}

function makeEmitter(rng, {
  id,
  name,
  family,
  textures,
  sheets = {},
  burst = false,
  layer = 'main',
}) {
  const palette = tintPalette(rng, family);
  const tex = pick(rng, textures) || FALLBACK_TEXTURES[0];
  const additive = layer === 'glow' || layer === 'sparks' || family === 'Fire' || family === 'Magic'
    || (family === 'Combat' && layer !== 'smoke');

  const shapes = layer === 'sparks'
    ? ['cone', 'sphere', 'point']
    : layer === 'smoke'
      ? ['cone', 'disc', 'sphere']
      : ['cone', 'disc', 'sphere', 'box', 'point'];
  const shape = pick(rng, shapes);

  const looping = !burst;
  const emissionRate = looping
    ? round(between(rng, layer === 'sparks' ? 12 : 18, layer === 'smoke' ? 40 : 90))
    : 0;
  const duration = looping ? 0 : round(between(rng, 0.2, 0.9));
  const burstCount = burst ? Math.round(between(rng, 12, 50)) : 0;

  const sizeBase = layer === 'sparks'
    ? between(rng, 0.02, 0.06)
    : layer === 'glow'
      ? between(rng, 0.15, 0.4)
      : layer === 'smoke'
        ? between(rng, 0.12, 0.35)
        : between(rng, 0.06, 0.2);

  const speedLo = layer === 'sparks' ? between(rng, 1.2, 2.5) : between(rng, 0.15, 0.8);
  const speedHi = speedLo + between(rng, 0.3, layer === 'sparks' ? 2.5 : 1.2);

  const lifeLo = layer === 'glow'
    ? between(rng, 0.08, 0.2)
    : layer === 'sparks'
      ? between(rng, 0.2, 0.5)
      : between(rng, 0.5, 1.8);
  const lifeHi = lifeLo + between(rng, 0.15, layer === 'smoke' ? 2.2 : 0.8);

  const gravity = family === 'Fire' || family === 'Smoke and Gas'
    ? round(between(rng, 0.05, 0.4))
    : family === 'Combat' && layer === 'sparks'
      ? round(between(rng, -8, -3))
      : round(between(rng, -1.5, 0.35));

  const emitter = normalizeParticleEmitterDefinition({
    id,
    name,
    enabled: true,
    maxParticles: Math.round(between(rng, 40, layer === 'smoke' ? 160 : 120)),
    emissionRate,
    duration,
    burstCount,
    burstInterval: 0,
    shape,
    shapeRadius: round(between(rng, 0.05, 0.45)),
    shapeSize: {
      x: round(between(rng, 0.2, 1.5)),
      y: round(between(rng, 0.05, 0.4)),
      z: round(between(rng, 0.2, 1.5)),
    },
    shapeEmitFromVolume: shape === 'box' || shape === 'sphere' ? rng() > 0.4 : false,
    direction: { x: 0, y: family === 'Environment' && rng() > 0.5 ? -1 : 1, z: 0 },
    spread: round(between(rng, 12, layer === 'sparks' ? 70 : 45)),
    speedMin: round(speedLo),
    speedMax: round(speedHi),
    gravity,
    drag: round(between(rng, 0.05, 0.7)),
    turbulence: round(between(rng, 0.05, 0.7)),
    turbulenceFrequency: round(between(rng, 0.4, 1.4)),
    startRotation: 0,
    startRotationRandom: round(between(rng, 0, Math.PI)),
    angularVelocityMin: round(between(rng, -2, 0)),
    angularVelocityMax: round(between(rng, 0, 2)),
    lifetimeMin: round(lifeLo),
    lifetimeMax: round(lifeHi),
    blending: additive ? 'additive' : 'normal',
    textureAssetId: tex,
    sizeMin: round(sizeBase),
    sizeMax: round(sizeBase * between(rng, 1.2, 1.8)),
    sizeOverLife: [
      { t: 0, value: round(between(rng, 0.5, 1)) },
      { t: 0.35, value: round(between(rng, 1, 1.4)) },
      { t: 1, value: round(between(rng, 0.15, 0.7)) },
    ],
    colorOverLife: [
      { t: 0, value: palette[0] },
      { t: 0.45, value: palette[1] },
      { t: 1, value: palette[2] },
    ],
    opacityOverLife: [
      { t: 0, value: layer === 'smoke' ? round(between(rng, 0.2, 0.45)) : 1 },
      { t: 0.25, value: round(between(rng, 0.55, 1)) },
      { t: 1, value: 0 },
    ],
    velocityOverLife: [
      { t: 0, value: 1 },
      { t: 1, value: round(between(rng, 0.4, 1)) },
    ],
    simulationSpace: family === 'Environment' && rng() > 0.5 ? 'world' : 'local',
    sizeAttenuation: true,
    depthWrite: false,
  });

  const sheet = normalizeSpriteSheet(sheets[tex]);
  if (!sheet) return emitter;
  const startFrame = isStillsSpriteSheet(sheet)
    ? Math.floor(rng() * sheet.frameCount) % sheet.frameCount
    : 0;
  return normalizeParticleEmitterDefinition({
    ...emitter,
    flipbook: flipbookFromSpriteSheet(sheet, emitter, { startFrame }),
  });
}

/**
 * Build a random particle system from available texture ids.
 *
 * @param {{
 *   textureIds?: string[],
 *   spriteSheets?: Record<string, object>,
 *   prompt?: string,
 *   seed?: number,
 *   preserveId?: string|null,
 *   preserveName?: string|null,
 * }} [opts]
 */
export function generateRandomParticleEffect(opts = {}) {
  const seed = Number.isFinite(Number(opts.seed))
    ? Math.round(Number(opts.seed))
    : (Math.floor(Math.random() * 1e9) + 1);
  const rng = mulberry32(seed);

  const allTextures = (Array.isArray(opts.textureIds) ? opts.textureIds : [])
    .map((id) => String(id || '').trim())
    .filter((id) => id.startsWith('tex_particle_'));
  const textures = allTextures.length ? allTextures : [...FALLBACK_TEXTURES];

  const hinted = inferFamily(opts.prompt);
  const family = hinted || pick(rng, CATEGORIES);
  const prefixes = familyTexturePrefixes(family);
  const pool = texturePool(textures, prefixes);

  const burst = family === 'Combat' ? rng() > 0.35 : rng() > 0.78;
  const layerCount = burst
    ? (rng() > 0.4 ? 3 : 2)
    : (rng() > 0.55 ? 3 : 2);

  const layers = ['main'];
  if (layerCount >= 2) layers.push(rng() > 0.45 ? 'sparks' : 'smoke');
  if (layerCount >= 3) layers.push(layers.includes('smoke') ? 'sparks' : 'glow');

  const emitters = layers.map((layer, i) => makeEmitter(rng, {
    id: `em_${layer}_${i}`,
    name: layer === 'main' ? 'Core' : layer === 'sparks' ? 'Sparks' : layer === 'glow' ? 'Glow' : 'Smoke',
    family,
    textures: pool,
    sheets: opts.spriteSheets || {},
    burst,
    layer,
  }));

  const adj = pick(rng, NAME_ADJECTIVES);
  const noun = pick(rng, NAME_NOUNS);
  const name = opts.preserveName
    || (opts.prompt && String(opts.prompt).trim()
      ? String(opts.prompt).trim().replace(/\s+/g, ' ').slice(0, 48)
      : `${adj} ${noun}`);

  const tags = [
    family.toLowerCase().split(' ')[0],
    burst ? 'burst' : 'loop',
    'random',
    ...pickN(rng, ['warm', 'cool', 'dense', 'soft', 'bright', 'ambient'], 2),
  ];

  return normalizeParticleSystemDefinition({
    id: opts.preserveId || createId('fx'),
    name,
    category: family,
    description: opts.prompt?.trim()
      ? `Random ${family.toLowerCase()} effect for: ${String(opts.prompt).trim().slice(0, 80)}`
      : `Random ${family.toLowerCase()} effect (seed ${seed}).`,
    tags,
    seed,
    emitters,
  });
}

/** Lightly re-roll an existing draft (keeps id/name when asked). */
export function randomizeParticleEffect(current, opts = {}) {
  return generateRandomParticleEffect({
    ...opts,
    preserveId: current?.id || opts.preserveId || null,
    preserveName: opts.keepName ? (current?.name || null) : null,
    seed: opts.seed,
  });
}
