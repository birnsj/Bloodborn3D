/**
 * Offline random particle composer — builds V2 multi-emitter effects from
 * available particle textures / shapes / curves. No network, no spend.
 * Sprite sheets are used only when `includeFlipbooks` is on. Each sheet is its own stationary
 * emitter: colour and size can vary, speed, gravity, and spread stay at zero so the flipbook
 * does not leave its spot. `includeEmitters` (default on) adds the usual spray layers.
 * On a stills sheet the flipbook emitter shows one randomly chosen still.
 */
import { createId } from '../core/ids.js';
import { isStillsSpriteSheet, normalizeSpriteSheet } from '../assets/spriteSheet.js';
import {
  directionVectorFromPresetId,
  normalizeParticleEmitterDefinition,
} from './particleEmitterDefinition.js';
import { normalizeParticleSystemDefinition } from './ParticleSystemDefinition.js';
import { flipbookFromSpriteSheet } from './particleSpriteSheet.js';
import { particleSheetNeedsAdditive } from './particleBlackMatte.js';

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

/** Bright hue around the colour wheel, for the Random Generate palette sliders. */
export function hueToHex(hue) {
  const h = ((Number(hue) % 360) + 360) % 360;
  const s = 0.78;
  const l = 0.52;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return hexFromRgb((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function rgbFromHex(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Null keeps the hint / family colour. A hex is used when Random is off. */
function forcedTint(random, color) {
  if (random !== false) return null;
  return rgbFromHex(color);
}

const COLOR_WORDS = Object.freeze({
  red: [214, 42, 42],
  crimson: [176, 24, 48],
  maroon: [128, 24, 36],
  orange: [232, 112, 28],
  yellow: [232, 196, 48],
  gold: [212, 164, 48],
  golden: [212, 164, 48],
  green: [48, 168, 64],
  lime: [132, 204, 48],
  blue: [48, 104, 214],
  navy: [28, 48, 128],
  cyan: [40, 188, 204],
  teal: [32, 148, 140],
  purple: [132, 64, 196],
  violet: [132, 64, 196],
  magenta: [196, 48, 164],
  pink: [224, 96, 156],
  brown: [132, 84, 48],
  white: [236, 236, 236],
  black: [28, 28, 28],
  grey: [128, 128, 128],
  gray: [128, 128, 128],
  silver: [188, 192, 198],
});

function inferTint(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  const hex = p.match(/#([0-9a-f]{6})\b/);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  for (const [word, rgb] of Object.entries(COLOR_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(p)) return rgb;
  }
  return null;
}

function inferMulticolor(prompt = '') {
  return /\b(multi[\s-]?colou?r(?:ed|s)?|rainbows?)\b/.test(String(prompt || '').toLowerCase());
}

const RAINBOW_HUES = Object.freeze([
  [230, 48, 56],
  [236, 132, 36],
  [236, 208, 48],
  [56, 188, 72],
  [48, 196, 208],
  [56, 112, 220],
  [148, 72, 212],
  [220, 64, 168],
]);

function rainbowPalette(colorIndex = 0, rainbowOffset = 0) {
  const start = (rainbowOffset + colorIndex * 2) % RAINBOW_HUES.length;
  return [0, 3, 5].map((step) => {
    const [r, g, b] = RAINBOW_HUES[(start + step) % RAINBOW_HUES.length];
    return hexFromRgb(r, g, b);
  });
}

function paletteFromTint(rng, rgb) {
  const [r, g, b] = rgb;
  const lift = 28 + rng() * 24;
  const dark = 0.28 + rng() * 0.12;
  return [
    hexFromRgb(Math.min(255, r + lift), Math.min(255, g + lift), Math.min(255, b + lift)),
    hexFromRgb(r, g, b),
    hexFromRgb(r * dark, g * dark, b * dark),
  ];
}

function effectPalette(rng, family, tint, hint = null, colorIndex = 0) {
  if (hint?.multicolor) return rainbowPalette(colorIndex, hint.rainbowOffset || 0);
  return tint ? paletteFromTint(rng, tint) : tintPalette(rng, family);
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

function textureIdRest(id) {
  return String(id || '').replace(/^tex_particle_/, '').replace(/^(rp|unity)_/, '');
}

function idHasPrefix(id, prefix) {
  const rest = textureIdRest(id);
  return rest === prefix || rest.startsWith(`${prefix}_`);
}

/** Family of a sprite sheet from its id, so a Fire hint can pick Fire sheets. */
function sheetFamily(id) {
  const rest = textureIdRest(id).toLowerCase();
  if (/(^|_)explosion/.test(rest)) return 'Combat';
  if (/(^|_)(fire_ball|flame|small_flame|fire)/.test(rest)) return 'Fire';
  if (/(^|_)(candle_smoke|disc_smoke|wispy_smoke|cloud|smoke)/.test(rest)) return 'Smoke and Gas';
  if (/(^|_)(floaty|random_selection|star|magic)/.test(rest)) return 'Magic';
  return null;
}

function texturePool(allIds, prefixes) {
  const ids = allIds.filter((id) => prefixes.some((p) => idHasPrefix(id, p)));
  return ids.length ? ids : allIds;
}

function textureAliases(id) {
  const rest = String(id || '').replace(/^tex_particle_/, '').toLowerCase();
  const bare = textureIdRest(id).toLowerCase();
  return [String(id || '').toLowerCase(), rest, bare, bare.replace(/_/g, ' ')];
}

function namedExactTextureIds(prompt, textureIds) {
  const p = ` ${String(prompt || '').toLowerCase()} `;
  return textureIds.filter((id) => textureAliases(id).some((alias) => {
    if (!alias || alias.length < 4) return false;
    if (!/\d/.test(alias) && !/(glow|selection|floaty)/.test(alias)) return false;
    return p.includes(` ${alias} `) || p.includes(alias);
  }));
}

const PUFF_SMOKE_IDS = Object.freeze([
  'tex_particle_smoke_01',
  'tex_particle_smoke_02',
  'tex_particle_smoke_03',
  'tex_particle_smoke_04',
  'tex_particle_smoke_05',
  'tex_particle_smoke_06',
  'tex_particle_smoke_07',
  'tex_particle_smoke_08',
]);

function inferFamily(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  if (!p.trim()) return null;
  if (/\b(fire|flame|ember|embers|lava|forge|torch|candle|bonfire|phoenix|campfire|match)\b/.test(p)) return 'Fire';
  if (/\b(smoke|gas|steam|mist|fog|exhaust|vapor|poison|acid|chimney|cigarette|incense)\b/.test(p)) {
    return 'Smoke and Gas';
  }
  if (/\b(blood|spark|sparks|slash|muzzle|explosion|impact|bullet|grenade|sword|shield|rocket|arrow)\b/.test(p)) {
    return 'Combat';
  }
  if (/\b(magic|arcane|holy|portal|heal|healing|enchant|necro|necrotic|teleport|ice|electric|electrical|aura|fireball|lensflare|lensflares|lens flare)\b/.test(p)) {
    return 'Magic';
  }
  if (/\b(rain|snow|dust|leaf|leaves|sand|sandstorm|water|bubble|bubbles|confetti|blossom|blossoms|lightning|ash|firefly|fireflies|fountain)\b/.test(p)) {
    return 'Environment';
  }
  return null;
}

function familyTexturePrefixes(family) {
  switch (family) {
    case 'Fire':
      return ['flame', 'fire', 'flare', 'scorch', 'light'];
    case 'Smoke and Gas':
      return ['smoke'];
    case 'Combat':
      return ['spark', 'muzzle', 'slash', 'dirt', 'scratch', 'trace', 'light', 'fire'];
    case 'Magic':
      return ['magic', 'star', 'twirl', 'symbol', 'light', 'flare', 'trace', 'spotlight', 'effect'];
    case 'Environment':
      return ['circle', 'dirt', 'smoke', 'window', 'scratch', 'light', 'star'];
    default:
      return ['smoke', 'fire', 'flame', 'spark', 'circle', 'magic', 'star', 'light'];
  }
}

const TEXTURE_SYNONYMS = Object.freeze({
  flame: ['flame', 'flames'],
  fire: ['fire'],
  smoke: ['smoke'],
  spark: ['spark', 'sparks'],
  star: ['star', 'stars'],
  magic: ['magic'],
  circle: ['circle', 'circles', 'disc', 'discs'],
  window: ['window', 'windows'],
  dirt: ['dirt'],
  slash: ['slash', 'slashes'],
  muzzle: ['muzzle'],
  scorch: ['scorch'],
  scratch: ['scratch', 'scratches'],
  twirl: ['twirl', 'twirls'],
  symbol: ['symbol', 'symbols'],
  trace: ['trace', 'traces'],
  flare: ['flare', 'flares', 'lensflare', 'lensflares', 'lens flare'],
  light: ['light', 'lights'],
  spotlight: ['spotlight', 'spotlights', 'glow', 'glows'],
  effect: ['ray burst', 'effect 1', 'effect 2', 'effect 3', 'effect 4'],
  floaty: ['floaty'],
  random_selection: ['random selection', 'random_selection'],
  offset_glow: ['offset glow', 'offset_glow'],
});

const TEXTURE_FAMILY = Object.freeze({
  flame: 'Fire',
  fire: 'Fire',
  scorch: 'Fire',
  smoke: 'Smoke and Gas',
  spark: 'Combat',
  muzzle: 'Combat',
  slash: 'Combat',
  magic: 'Magic',
  star: 'Magic',
  twirl: 'Magic',
  symbol: 'Magic',
  spotlight: 'Magic',
  effect: 'Magic',
  floaty: 'Magic',
  random_selection: 'Magic',
  offset_glow: 'Magic',
  circle: 'Environment',
  dirt: 'Environment',
  window: 'Environment',
  scratch: 'Environment',
});

const EFFECT_HINTS = Object.freeze([
  { re: /\b(rain|water spray|raining)\b/, family: 'Environment', textures: ['circle'], ids: ['tex_particle_circle_01'], direction: 'down', gravity: -2 },
  { re: /\bsnow\b/, family: 'Environment', textures: ['circle'], ids: ['tex_particle_circle_03'], direction: 'down', gravity: -1.4 },
  { re: /\b(cherry blossom|blossoms)\b/, family: 'Environment', textures: ['circle'], ids: ['tex_particle_circle_05'], direction: 'down', gravity: -0.8 },
  { re: /\b(floating dust|blood spray)\b/, family: null, textures: ['circle'], ids: ['tex_particle_circle_01'] },
  { re: /\b(fountain|fountain mist)\b/, family: 'Environment', textures: ['smoke', 'circle'], ids: ['tex_particle_smoke_01', 'tex_particle_circle_03'] },
  { re: /\b(rising bubbles|bubbles|bubble)\b/, family: 'Environment', textures: ['window'], ids: ['tex_particle_window_01'], direction: 'up', gravity: 0.35 },
  { re: /\b(ice burst|ice)\b/, family: 'Magic', textures: ['window', 'smoke', 'light'], ids: ['tex_particle_window_03', 'tex_particle_smoke_01', 'tex_particle_light_01'] },
  { re: /\b(sandstorm|sand)\b/, family: 'Environment', textures: ['dirt'], ids: ['tex_particle_dirt_01', 'tex_particle_dirt_03'] },
  { re: /\b(falling ash|ash|dust impact)\b/, family: 'Environment', textures: ['dirt'], ids: ['tex_particle_dirt_01'] },
  { re: /\bdust\b/, family: 'Environment', textures: ['circle', 'dirt'], ids: ['tex_particle_circle_01', 'tex_particle_dirt_01'] },
  { re: /\b(falling leaves|leaves|leaf)\b/, family: 'Environment', textures: ['scratch'], ids: ['tex_particle_scratch_01'], direction: 'down', gravity: -0.8 },
  { re: /\bconfetti\b/, family: 'Environment', textures: ['scratch', 'slash'], ids: ['tex_particle_scratch_01', 'tex_particle_slash_01'] },
  { re: /\b(fireflies|firefly)\b/, family: 'Environment', textures: ['light'], ids: ['tex_particle_light_01'], direction: 'up' },
  { re: /\blightning\b/, family: 'Environment', textures: ['slash', 'light', 'spark', 'smoke'], ids: ['tex_particle_slash_03', 'tex_particle_light_03', 'tex_particle_spark_03', 'tex_particle_smoke_01'] },
  { re: /\b(sword slash|slash)\b/, family: 'Combat', textures: ['slash', 'spark'], ids: ['tex_particle_slash_03', 'tex_particle_spark_01'] },
  { re: /\b(muzzle flash|muzzle)\b/, family: 'Combat', textures: ['muzzle', 'smoke'], ids: ['tex_particle_muzzle_01', 'tex_particle_smoke_01'] },
  { re: /\b(metal sparks)\b/, family: 'Combat', textures: ['spark'], ids: ['tex_particle_spark_03'] },
  { re: /\b(sparks|embers|floating embers)\b/, textures: ['spark'], ids: ['tex_particle_spark_01', 'tex_particle_spark_03', 'tex_particle_spark_05'] },
  { re: /\bexplosion\b/, family: 'Combat', textures: ['fire', 'spark', 'light'], ids: ['tex_particle_light_01', 'tex_particle_fire_01', 'tex_particle_spark_01'] },
  { re: /\bgrenade\b/, family: 'Combat', textures: ['light', 'smoke', 'dirt'], ids: ['tex_particle_light_03', 'tex_particle_smoke_10', 'tex_particle_dirt_03'] },
  { re: /\brocket\b/, family: 'Combat', textures: ['fire', 'smoke'], ids: ['tex_particle_fire_01', 'tex_particle_smoke_05'] },
  { re: /\b(arrow impact|arrow)\b/, family: 'Combat', textures: ['dirt', 'smoke'], ids: ['tex_particle_dirt_01', 'tex_particle_smoke_03'] },
  { re: /\b(bullet impact|bullet)\b/, family: 'Combat', textures: ['dirt', 'spark'], ids: ['tex_particle_dirt_01', 'tex_particle_spark_01'] },
  { re: /\b(blood mist|blood)\b/, family: 'Combat', textures: ['smoke', 'circle'], ids: ['tex_particle_smoke_01', 'tex_particle_circle_01'] },
  { re: /\b(portal)\b/, family: 'Magic', textures: ['twirl', 'magic'], ids: ['tex_particle_twirl_01', 'tex_particle_magic_01'] },
  { re: /\b(teleport|twirl)\b/, family: 'Magic', textures: ['twirl', 'magic', 'flare'], ids: ['tex_particle_twirl_03', 'tex_particle_flare_01', 'tex_particle_magic_05'] },
  { re: /\b(holy light|holy)\b/, family: 'Magic', textures: ['light', 'star', 'symbol'], ids: ['tex_particle_light_03', 'tex_particle_star_07', 'tex_particle_symbol_01'] },
  { re: /\b(enchant|sparkles)\b/, family: 'Magic', textures: ['star', 'flare'], ids: ['tex_particle_star_01', 'tex_particle_flare_01'] },
  { re: /\b(arcane energy|arcane)\b/, family: 'Magic', textures: ['magic'], ids: ['tex_particle_magic_01'] },
  { re: /\b(magic projectile|magical projectile)\b/, family: 'Magic', textures: ['magic'], ids: ['tex_particle_magic_03'] },
  { re: /\b(healing aura|heal)\b/, family: 'Magic', textures: ['circle'], ids: ['tex_particle_circle_03'] },
  { re: /\b(campfire)\b/, family: 'Fire', textures: ['fire', 'flame', 'smoke'], ids: ['tex_particle_fire_01', 'tex_particle_flame_02', 'tex_particle_smoke_08'] },
  { re: /\b(bonfire)\b/, family: 'Fire', textures: ['fire', 'flame', 'spark', 'smoke'], ids: ['tex_particle_fire_02', 'tex_particle_flame_02', 'tex_particle_spark_05', 'tex_particle_smoke_10'] },
  { re: /\b(torch)\b/, family: 'Fire', textures: ['fire', 'smoke'], ids: ['tex_particle_fire_01', 'tex_particle_smoke_01'] },
  { re: /\b(candle)\b/, family: 'Fire', textures: ['flame', 'smoke'], ids: ['tex_particle_flame_01', 'tex_particle_smoke_03'] },
  { re: /\b(black exhaust|exhaust)\b/, family: 'Smoke and Gas', textures: ['smoke'], ids: ['tex_particle_smoke_10'] },
  { re: /\b(chimney)\b/, family: 'Smoke and Gas', textures: ['smoke'], ids: ['tex_particle_smoke_03', 'tex_particle_smoke_05'] },
  { re: /\b(cigarette)\b/, family: 'Smoke and Gas', textures: ['smoke'], ids: ['tex_particle_smoke_03'] },
  { re: /\b(heavy smoke)\b/, family: 'Smoke and Gas', textures: ['smoke'], ids: ['tex_particle_smoke_05'] },
  { re: /\b(poison|acid)\b/, family: 'Smoke and Gas', textures: ['smoke', 'circle'], ids: ['tex_particle_smoke_08', 'tex_particle_circle_01', 'tex_particle_circle_05'] },
  { re: /\b(smoke|steam|mist|fog|vapor|incense)\b/, family: 'Smoke and Gas', textures: ['smoke'], ids: [...PUFF_SMOKE_IDS] },
]);

function textureTokensFromIds(ids, sheets = {}) {
  const tokens = new Set();
  for (const id of ids) {
    // Sheet ids stay out of spray-name matching. "explosion" still picks Kenney spray
    // textures; Flipbook emitters use the sheet family instead.
    if (normalizeSpriteSheet(sheets[id])) continue;
    const rest = textureIdRest(id);
    const token = rest.replace(/_\d+$/, '');
    if (token) tokens.add(token);
  }
  return [...tokens];
}

function namedTexturePrefixes(prompt, textureIds, sheets = {}) {
  const p = String(prompt || '').toLowerCase();
  const found = [];
  const tokens = textureTokensFromIds(textureIds, sheets);
  for (const token of tokens) {
    const words = TEXTURE_SYNONYMS[token] || [token.replace(/_/g, ' ')];
    if (words.some((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(p))) {
      found.push(token);
    }
  }
  return found;
}

function impliedTint(prompt) {
  const p = String(prompt || '').toLowerCase();
  if (/\b(poison|acid|toxic)\b/.test(p)) return COLOR_WORDS.green;
  if (/\bblood\b/.test(p)) return COLOR_WORDS.red;
  return null;
}

function parseParticleHint(prompt = '', textureIds = [], sheets = {}) {
  const p = String(prompt || '').toLowerCase();
  const hint = {
    family: inferFamily(p),
    tint: inferMulticolor(p) ? null : (inferTint(p) || impliedTint(p)),
    multicolor: inferMulticolor(p),
    rainbowOffset: 0,
    texturePrefixes: [],
    preferredIds: [],
    exactIds: [],
    sizeScale: 1,
    speedScale: 1,
    densityScale: 1,
    lifeScale: 1,
    spreadScale: 1,
    direction: null,
    gravity: null,
    shape: null,
    blending: null,
    grow: null,
    turbulence: null,
  };
  if (!p.trim()) return hint;

  const catalog = textureIds.length ? textureIds : FALLBACK_TEXTURES;
  hint.exactIds = namedExactTextureIds(p, catalog);
  const named = namedTexturePrefixes(p, catalog, sheets);
  const effect = EFFECT_HINTS.find((row) => row.re.test(p)) || null;
  hint.texturePrefixes = hint.exactIds.length
    ? []
    : (named.length ? named : (effect?.textures ? [...effect.textures] : []));
  hint.preferredIds = hint.exactIds.length
    ? [...hint.exactIds]
    : (named.length ? [] : (effect?.ids ? [...effect.ids] : []));
  if (!hint.family && effect?.family) hint.family = effect.family;
  if (!hint.family && hint.texturePrefixes.length) {
    hint.family = TEXTURE_FAMILY[hint.texturePrefixes[0]] || null;
  }
  if (effect?.direction) hint.direction = effect.direction;
  if (effect?.gravity != null) hint.gravity = effect.gravity;

  if (/\b(big|large|huge|heavy)\b/.test(p)) hint.sizeScale = 1.85;
  if (/\b(small|tiny|thin)\b/.test(p)) hint.sizeScale = 0.45;
  if (/\b(slow|gentle)\b/.test(p)) hint.speedScale = 0.45;
  if (/\b(fast|swift|quick)\b/.test(p)) hint.speedScale = 1.8;
  if (/\b(dense|thick)\b/.test(p)) hint.densityScale = 1.7;
  if (/\b(sparse)\b/.test(p)) hint.densityScale = 0.45;
  if (/\b(long|lingering)\b/.test(p)) hint.lifeScale = 1.7;
  if (/\b(short|brief)\b/.test(p)) hint.lifeScale = 0.5;
  if (/\b(wide)\b/.test(p)) hint.spreadScale = 1.6;
  if (/\b(narrow)\b/.test(p)) hint.spreadScale = 0.45;
  if (/\b(rising|rise|upward|up)\b/.test(p)) {
    hint.direction = 'up';
    if (hint.gravity == null) hint.gravity = 0.3;
  }
  if (/\b(falling|fall|downward|down|raining)\b/.test(p)) {
    hint.direction = 'down';
    if (hint.gravity == null) hint.gravity = -1.2;
  }
  if (/\b(left)\b/.test(p)) hint.direction = 'left';
  if (/\b(right)\b/.test(p)) hint.direction = 'right';
  if (/\b(forward)\b/.test(p)) hint.direction = 'forward';
  if (/\b(back|backward)\b/.test(p)) hint.direction = 'back';
  if (/\b(float|still|stationary)\b/.test(p)) hint.direction = 'float';
  if (/\b(cone)\b/.test(p)) hint.shape = 'cone';
  if (/\b(sphere)\b/.test(p)) hint.shape = 'sphere';
  if (/\b(box)\b/.test(p)) hint.shape = 'box';
  if (/\b(point)\b/.test(p)) hint.shape = 'point';
  if (/\b(glow|additive)\b/.test(p)) hint.blending = 'additive';
  if (/\b(normal blend|solid)\b/.test(p)) hint.blending = 'normal';
  if (/\b(multiply)\b/.test(p)) hint.blending = 'multiply';
  if (/\b(grow|growing|expand|expanding)\b/.test(p)) hint.grow = true;
  if (/\b(shrink|shrinking)\b/.test(p)) hint.grow = false;
  if (/\b(swirl|swirling|turbulent|turbulence)\b/.test(p)) hint.turbulence = 1.4;
  return hint;
}

function prefixesForLayer(hint, family, layer) {
  if (hint.texturePrefixes.length) return hint.texturePrefixes;
  if (layer === 'smoke') return ['smoke'];
  if (layer === 'sparks') return ['spark', 'light', ...familyTexturePrefixes(family)];
  if (layer === 'glow') return ['light', 'flare', ...familyTexturePrefixes(family)];
  return familyTexturePrefixes(family);
}

function poolForLayer(textures, hint, family, layer) {
  let available = hint.preferredIds.filter((id) => textures.includes(id));
  if (available.length && hint.texturePrefixes.includes('smoke') && !available.some((id) => idHasPrefix(id, 'smoke'))) {
    available = [...available, ...texturePool(textures, ['smoke']).filter((id) => PUFF_SMOKE_IDS.includes(id) || idHasPrefix(id, 'smoke'))];
  }
  if (available.length) {
    if (layer === 'smoke') {
      const smoke = available.filter((id) => idHasPrefix(id, 'smoke'));
      if (smoke.length) return smoke;
    }
    if (layer === 'sparks') {
      const sparks = available.filter((id) => idHasPrefix(id, 'spark') || idHasPrefix(id, 'light'));
      if (sparks.length) return sparks;
    }
    if (layer === 'glow') {
      const glow = available.filter((id) => idHasPrefix(id, 'light') || idHasPrefix(id, 'flare'));
      if (glow.length) return glow;
    }
    if (layer === 'main') {
      const main = available.filter((id) => !idHasPrefix(id, 'smoke') || available.every((other) => idHasPrefix(other, 'smoke')));
      if (main.length) return main;
    }
    return available;
  }
  const prefixes = prefixesForLayer(hint, family, layer);
  if (!hint.exactIds.length && prefixes.length === 1 && prefixes[0] === 'smoke') {
    const puffs = textures.filter((id) => PUFF_SMOKE_IDS.includes(id));
    if (puffs.length) return puffs;
  }
  return texturePool(textures, prefixes);
}

function applySprayHint(emitter, hint) {
  if (!hint) return emitter;
  const sizeMin = round(Math.max(0.001, emitter.sizeMin * hint.sizeScale));
  const sizeMax = round(Math.max(sizeMin, emitter.sizeMax * hint.sizeScale));
  const speedMin = round(Math.max(0, emitter.speedMin * hint.speedScale));
  const speedMax = round(Math.max(speedMin, emitter.speedMax * hint.speedScale));
  let sizeOverLife = emitter.sizeOverLife;
  if (hint.grow === true) {
    sizeOverLife = [{ t: 0, value: 0.55 }, { t: 1, value: 1.45 }];
  } else if (hint.grow === false) {
    sizeOverLife = [{ t: 0, value: 1.2 }, { t: 1, value: 0.35 }];
  }
  return normalizeParticleEmitterDefinition({
    ...emitter,
    sizeMin,
    sizeMax,
    speedMin,
    speedMax,
    maxParticles: Math.max(1, Math.round(emitter.maxParticles * hint.densityScale)),
    emissionRate: round(emitter.emissionRate * hint.densityScale),
    lifetimeMin: round(Math.max(0.05, emitter.lifetimeMin * hint.lifeScale)),
    lifetimeMax: round(Math.max(emitter.lifetimeMin * hint.lifeScale, emitter.lifetimeMax * hint.lifeScale)),
    spread: round(Math.min(180, emitter.spread * hint.spreadScale)),
    direction: hint.direction ? directionVectorFromPresetId(hint.direction) : emitter.direction,
    gravity: hint.gravity == null ? emitter.gravity : hint.gravity,
    shape: hint.shape || emitter.shape,
    blending: hint.blending || emitter.blending,
    sizeOverLife,
    turbulence: hint.turbulence == null ? emitter.turbulence : hint.turbulence,
  });
}

function makeEmitter(rng, {
  id,
  name,
  family,
  textures,
  sheets = {},
  burst = false,
  layer = 'main',
  tint = null,
  hint = null,
  colorIndex = 0,
}) {
  const palette = effectPalette(rng, family, tint, hint, colorIndex);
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

  const hinted = applySprayHint(emitter, hint);
  const sheet = normalizeSpriteSheet(sheets[tex]);
  if (!sheet) return hinted;
  return withSheetFlipbook(rng, hinted, tex, sheet);
}

function withSheetFlipbook(rng, emitter, textureAssetId, sheet) {
  const startFrame = isStillsSpriteSheet(sheet)
    ? Math.floor(rng() * sheet.frameCount) % sheet.frameCount
    : 0;
  return normalizeParticleEmitterDefinition({
    ...emitter,
    textureAssetId,
    flipbook: flipbookFromSpriteSheet(sheet, emitter, { startFrame }),
  });
}

/**
 * A flipbook stays put. Colour, size, and blending can vary; anything that would move the
 * sprite off its spot stays at zero.
 */
function makeStationaryFlipbookEmitter(rng, {
  id, name, family, textureAssetId, sheet, loop = true, tint = null, hint = null, colorIndex = 0,
}) {
  const palette = effectPalette(rng, family, tint, hint, colorIndex);
  const sizeScale = hint?.sizeScale || 1;
  // Size attenuation is on, so these sizes match the old on-screen size at the default preview distance.
  const sizeMin = round(between(rng, 0.91, 1.5) * sizeScale);
  const sizeMax = round(Math.min(2.99 * sizeScale, sizeMin * between(rng, 1.25, 1.7)));
  const grow = hint?.grow == null ? rng() > 0.5 : hint.grow;
  const sizeOverLife = grow
    ? [
      { t: 0, value: round(between(rng, 0.55, 0.85)) },
      { t: 1, value: round(between(rng, 1.2, 1.6)) },
    ]
    : [
      { t: 0, value: round(between(rng, 1, 1.3)) },
      { t: 1, value: round(between(rng, 0.35, 0.7)) },
    ];
  const life = round(between(rng, 8, 14));
  // Consume the blend roll even when the sheet must stay additive, so later
  // emitters keep the same seed.
  const rolledBlend = hint?.blending || (rng() > 0.35 ? 'additive' : 'normal');
  const blending = particleSheetNeedsAdditive(textureAssetId) ? 'additive' : rolledBlend;
  const emitter = normalizeParticleEmitterDefinition({
    id,
    name,
    enabled: true,
    maxParticles: 1,
    emissionRate: loop ? 1 : 0,
    duration: loop ? 0 : life,
    burstCount: loop ? 0 : 1,
    burstInterval: 0,
    shape: 'point',
    shapeRadius: 0,
    shapeSize: { x: 0, y: 0, z: 0 },
    shapeEmitFromVolume: false,
    direction: { x: 0, y: 0, z: 0 },
    spread: 0,
    speedMin: 0,
    speedMax: 0,
    gravity: 0,
    drag: 0,
    turbulence: 0,
    turbulenceFrequency: 1,
    startRotation: 0,
    startRotationRandom: 0,
    angularVelocityMin: 0,
    angularVelocityMax: 0,
    lifetimeMin: life,
    lifetimeMax: life,
    blending,
    textureAssetId,
    sizeMin,
    sizeMax,
    sizeOverLife,
    colorOverLife: [
      { t: 0, value: palette[0] },
      { t: 0.5, value: palette[1] },
      { t: 1, value: palette[2] },
    ],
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
  const next = withSheetFlipbook(rng, emitter, textureAssetId, sheet);
  // A long life would make the lifetime speed crawl. Sheets with no preferred speed play at 12.
  const fps = sheet.fps === null ? 12 : next.flipbook.fps;
  return normalizeParticleEmitterDefinition({
    ...next,
    flipbook: { ...next.flipbook, fps, loop },
  });
}

/** Add one or more stationary flipbook emitters. Spray emitters are left alone. */
function appendFlipbookEmitters(rng, emitters, sheetIds, sheets, family, loop = true, tint = null, hint = null) {
  if (!sheetIds.length) return emitters;
  const exactSheets = hint?.exactIds?.length
    ? sheetIds.filter((id) => hint.exactIds.includes(id))
    : [];
  const familySheets = family
    ? sheetIds.filter((id) => sheetFamily(id) === family)
    : [];
  const prefixSheets = hint?.texturePrefixes?.length
    ? sheetIds.filter((id) => hint.texturePrefixes.some((prefix) => idHasPrefix(id, prefix)))
    : [];
  // Family first: an "explosion" spray uses fire/spark/light stills, but the flipbook
  // should be an explosion sheet, not a fire-ball sheet whose id starts with fire.
  const pool = exactSheets.length
    ? exactSheets
    : (familySheets.length ? familySheets : (prefixSheets.length ? prefixSheets : sheetIds));
  const count = 1 + Math.floor(rng() * Math.min(3, Math.max(1, pool.length)));
  const added = [];
  for (let i = 0; i < count; i += 1) {
    const textureAssetId = pick(rng, pool);
    const sheet = normalizeSpriteSheet(sheets[textureAssetId]);
    if (!sheet) continue;
    added.push(makeStationaryFlipbookEmitter(rng, {
      id: `em_flipbook_${i}`,
      name: count === 1 ? 'Flipbook' : `Flipbook ${i + 1}`,
      family,
      textureAssetId,
      sheet,
      loop,
      tint,
      hint,
      colorIndex: emitters.length + i,
    }));
  }
  return [...emitters, ...added];
}

/**
 * Build a random particle system from available texture ids.
 *
 * @param {{
 *   textureIds?: string[],
 *   spriteSheets?: Record<string, object>,
 *   includeFlipbooks?: boolean,
 *   includeEmitters?: boolean,
 *   emitterLoop?: boolean,
 *   flipbookLoop?: boolean,
 *   emitterColorRandom?: boolean,
 *   flipbookColorRandom?: boolean,
 *   emitterColor?: string,
 *   flipbookColor?: string,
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
  const sheets = opts.spriteSheets && typeof opts.spriteSheets === 'object' ? opts.spriteSheets : {};
  const includeFlipbooks = opts.includeFlipbooks === true;
  const includeEmitters = opts.includeEmitters !== false;
  if (!includeEmitters && !includeFlipbooks) {
    throw new Error('Check Emitter or Flipbook.');
  }
  const sheetIds = includeFlipbooks
    ? allTextures.filter((id) => normalizeSpriteSheet(sheets[id]))
    : [];
  if (includeFlipbooks && !includeEmitters && !sheetIds.length) {
    throw new Error('No sprite sheets available for a flipbook.');
  }
  const singleIds = allTextures.filter((id) => !normalizeSpriteSheet(sheets[id]));
  // Sheets stay out of the spray pool. Flipbook emitters are added separately and stay still.
  const textures = singleIds.length ? singleIds : [...FALLBACK_TEXTURES];

  const hint = parseParticleHint(opts.prompt, allTextures.length ? allTextures : textures, sheets);
  if (hint.multicolor) hint.rainbowOffset = Math.floor(rng() * RAINBOW_HUES.length);
  const family = hint.family || pick(rng, CATEGORIES);
  const tint = hint.tint;
  const emitterTint = forcedTint(opts.emitterColorRandom, opts.emitterColor);
  const flipbookTint = forcedTint(opts.flipbookColorRandom, opts.flipbookColor);
  const sprayHint = emitterTint ? { ...hint, multicolor: false } : hint;
  const sprayTint = emitterTint || tint;
  const bookHint = flipbookTint ? { ...hint, multicolor: false } : hint;
  const bookTint = flipbookTint || tint;

  const emitterLoop = opts.emitterLoop !== false;
  const flipbookLoop = opts.flipbookLoop !== false;
  const burst = includeEmitters && !emitterLoop;
  const layerCount = burst
    ? (rng() > 0.4 ? 3 : 2)
    : (rng() > 0.55 ? 3 : 2);

  const layers = ['main'];
  if (layerCount >= 2) layers.push(rng() > 0.45 ? 'sparks' : 'smoke');
  if (layerCount >= 3) layers.push(layers.includes('smoke') ? 'sparks' : 'glow');

  const spray = includeEmitters
    ? layers.map((layer, i) => makeEmitter(rng, {
      id: `em_${layer}_${i}`,
      name: layer === 'main' ? 'Core' : layer === 'sparks' ? 'Sparks' : layer === 'glow' ? 'Glow' : 'Smoke',
      family,
      textures: poolForLayer(textures, hint, family, layer),
      sheets: {},
      burst,
      layer,
      tint: sprayTint,
      hint: sprayHint,
      colorIndex: i,
    }))
    : [];
  const emitters = includeFlipbooks
    ? appendFlipbookEmitters(rng, spray, sheetIds, sheets, family, flipbookLoop, bookTint, bookHint)
    : spray;

  const adj = pick(rng, NAME_ADJECTIVES);
  const noun = pick(rng, NAME_NOUNS);
  const name = opts.preserveName
    || (opts.prompt && String(opts.prompt).trim()
      ? String(opts.prompt).trim().replace(/\s+/g, ' ').slice(0, 48)
      : `${adj} ${noun}`);

  const tags = [
    family.toLowerCase().split(' ')[0],
    (includeEmitters ? emitterLoop : flipbookLoop) ? 'loop' : 'burst',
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

function hintWantsTextures(hint) {
  return Boolean(
    hint?.exactIds?.length
    || hint?.preferredIds?.length
    || hint?.texturePrefixes?.length
    || hint?.family,
  );
}

function emitterLooksLikeFlipbook(emitter, sheets) {
  if (normalizeSpriteSheet(sheets?.[emitter?.textureAssetId])) return true;
  const fb = emitter?.flipbook;
  return Boolean(fb && (fb.frameCount > 1 || fb.columns > 1 || fb.rows > 1));
}

function layerFromEmitter(emitter) {
  const name = String(emitter?.name || '').toLowerCase();
  if (name.includes('smoke')) return 'smoke';
  if (name.includes('spark')) return 'sparks';
  if (name.includes('glow')) return 'glow';
  return 'main';
}

function flipbookPool(sheetIds, family, hint) {
  const exactSheets = hint?.exactIds?.length
    ? sheetIds.filter((id) => hint.exactIds.includes(id))
    : [];
  const familySheets = family
    ? sheetIds.filter((id) => sheetFamily(id) === family)
    : [];
  const prefixSheets = hint?.texturePrefixes?.length
    ? sheetIds.filter((id) => hint.texturePrefixes.some((prefix) => idHasPrefix(id, prefix)))
    : [];
  if (exactSheets.length) return exactSheets;
  if (familySheets.length) return familySheets;
  if (prefixSheets.length) return prefixSheets;
  return sheetIds;
}

function retintColorKeys(keys, palette) {
  const source = Array.isArray(keys) && keys.length
    ? keys
    : [{ t: 0, value: palette[0] }, { t: 0.5, value: palette[1] }, { t: 1, value: palette[2] }];
  return source.map((key, i) => {
    const idx = source.length === 1
      ? 1
      : Math.round((i / (source.length - 1)) * (palette.length - 1));
    return { t: key.t, value: palette[Math.max(0, Math.min(palette.length - 1, idx))] };
  });
}

function jitterValue(rng, value, amount = 0.12) {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return n * (1 + (rng() * 2 - 1) * amount);
}

function keepFlipbookStationary(emitter, loop) {
  const life = Math.max(emitter.lifetimeMin || 8, emitter.lifetimeMax || 8);
  return normalizeParticleEmitterDefinition({
    ...emitter,
    maxParticles: 1,
    emissionRate: loop ? 1 : 0,
    duration: loop ? 0 : life,
    burstCount: loop ? 0 : 1,
    burstInterval: 0,
    shape: 'point',
    direction: { x: 0, y: 0, z: 0 },
    spread: 0,
    speedMin: 0,
    speedMax: 0,
    gravity: 0,
    drag: 0,
    turbulence: 0,
    flipbook: emitter.flipbook ? { ...emitter.flipbook, loop } : emitter.flipbook,
  });
}

/**
 * Keep the current particle and apply the Random generate Hint to it.
 * Empty Hint lightly varies size, speed, and life. Textures stay unless the Hint names them.
 *
 * @param {object} current
 * @param {object} [opts]
 */
export function refineRandomParticleEffect(current, opts = {}) {
  const draft = normalizeParticleSystemDefinition(current || {});
  if (!draft.emitters?.length) {
    throw new Error('Open a particle effect to refine.');
  }
  const seed = Number.isFinite(Number(opts.seed))
    ? Math.round(Number(opts.seed))
    : (Math.floor(Math.random() * 1e9) + 1);
  const rng = mulberry32(seed);
  const allTextures = (Array.isArray(opts.textureIds) ? opts.textureIds : [])
    .map((id) => String(id || '').trim())
    .filter((id) => id.startsWith('tex_particle_'));
  const sheets = opts.spriteSheets && typeof opts.spriteSheets === 'object' ? opts.spriteSheets : {};
  const catalog = allTextures.length ? allTextures : [...FALLBACK_TEXTURES];
  const hint = parseParticleHint(opts.prompt, catalog, sheets);
  if (hint.multicolor) hint.rainbowOffset = Math.floor(rng() * RAINBOW_HUES.length);
  const family = hint.family || draft.category || 'Fire';
  const tint = hint.tint;
  const emitterTint = forcedTint(opts.emitterColorRandom, opts.emitterColor);
  const flipbookTint = forcedTint(opts.flipbookColorRandom, opts.flipbookColor);
  const sprayHint = emitterTint ? { ...hint, multicolor: false } : hint;
  const sprayTint = emitterTint || tint;
  const bookHint = flipbookTint ? { ...hint, multicolor: false } : hint;
  const bookTint = flipbookTint || tint;
  const emptyHint = !String(opts.prompt || '').trim();
  const swapTextures = hintWantsTextures(hint);
  const singleIds = catalog.filter((id) => !normalizeSpriteSheet(sheets[id]));
  const textures = singleIds.length ? singleIds : [...FALLBACK_TEXTURES];
  const sheetIds = catalog.filter((id) => normalizeSpriteSheet(sheets[id]));
  const emitters = draft.emitters.map((emitter, i) => {
    const flipbook = emitterLooksLikeFlipbook(emitter, sheets);
    let next = { ...emitter };
    if (swapTextures) {
      if (flipbook && sheetIds.length) {
        const pool = flipbookPool(sheetIds, family, hint);
        const textureAssetId = pick(rng, pool) || next.textureAssetId;
        const sheet = normalizeSpriteSheet(sheets[textureAssetId]);
        next.textureAssetId = textureAssetId;
        if (sheet) next = withSheetFlipbook(rng, next, textureAssetId, sheet);
      } else if (!flipbook) {
        const pool = poolForLayer(textures, hint, family, layerFromEmitter(emitter));
        next.textureAssetId = pick(rng, pool) || next.textureAssetId;
      }
    }
    if (flipbook) {
      const sizeScale = hint.sizeScale || 1;
      next.sizeMin = round(Math.max(0.001, next.sizeMin * sizeScale));
      next.sizeMax = round(Math.max(next.sizeMin, next.sizeMax * sizeScale));
      if (hint.grow === true) {
        next.sizeOverLife = [{ t: 0, value: 0.55 }, { t: 1, value: 1.45 }];
      } else if (hint.grow === false) {
        next.sizeOverLife = [{ t: 0, value: 1.2 }, { t: 1, value: 0.35 }];
      }
      if (hint.blending) {
        next.blending = particleSheetNeedsAdditive(next.textureAssetId) ? 'additive' : hint.blending;
      }
      if (emptyHint) {
        next.sizeMin = round(Math.max(0.001, jitterValue(rng, next.sizeMin)));
        next.sizeMax = round(Math.max(next.sizeMin, jitterValue(rng, next.sizeMax)));
      }
      if (bookTint || bookHint.multicolor) {
        next.colorOverLife = retintColorKeys(
          next.colorOverLife,
          effectPalette(rng, family, bookTint, bookHint, i),
        );
      }
      const loop = next.flipbook?.loop !== false;
      return keepFlipbookStationary(next, loop);
    }
    next = applySprayHint(normalizeParticleEmitterDefinition(next), hint);
    if (emptyHint) {
      next = normalizeParticleEmitterDefinition({
        ...next,
        sizeMin: round(Math.max(0.001, jitterValue(rng, next.sizeMin))),
        sizeMax: round(Math.max(next.sizeMin, jitterValue(rng, next.sizeMax))),
        speedMin: round(Math.max(0, jitterValue(rng, next.speedMin))),
        speedMax: round(Math.max(next.speedMin, jitterValue(rng, next.speedMax))),
        lifetimeMin: round(Math.max(0.05, jitterValue(rng, next.lifetimeMin))),
        lifetimeMax: round(Math.max(next.lifetimeMin, jitterValue(rng, next.lifetimeMax))),
        spread: round(Math.min(180, Math.max(0, jitterValue(rng, next.spread)))),
      });
    }
    if (sprayTint || sprayHint.multicolor) {
      next = normalizeParticleEmitterDefinition({
        ...next,
        colorOverLife: retintColorKeys(
          next.colorOverLife,
          effectPalette(rng, family, sprayTint, sprayHint, i),
        ),
      });
    }
    return next;
  });

  return normalizeParticleSystemDefinition({
    ...draft,
    category: hint.family || draft.category,
    description: String(opts.prompt || '').trim()
      ? `Refined ${String(family).toLowerCase()} effect for: ${String(opts.prompt).trim().slice(0, 80)}`
      : draft.description,
    seed,
    emitters,
  });
}
