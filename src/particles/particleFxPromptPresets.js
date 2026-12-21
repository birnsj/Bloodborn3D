/**
 * Visual FX generate presets. Subject text only — OpenArt still appends
 * sprite / flipbook grid constraints. Flipbook Loop sentences are added
 * from the OpenArt Flipbook Loop checkbox. Emitter stills have no Loop box.
 */

import {
  OPENART_BLACK_AND_WHITE_CONSTRAINT,
  OPENART_GENERATION_SLIDERS,
  normalizeOpenArtGenerationSliders,
  particleOpenArtChaosConstraint,
  particleOpenArtLoopConstraint,
  particleOpenArtSizeConstraint,
  particleOpenArtStyleConstraint,
} from './particleOpenArtJobs.js';

export const PARTICLE_FX_PROMPT_CATEGORIES = Object.freeze([
  'Fire',
  'Smoke and Gas',
  'Combat',
  'Magic',
  'Environment',
]);

function subjectFrom(prompt) {
  return String(prompt || '')
    .replace(/,?\s*game VFX(?: sprite)?, isolated on (?:black|transparency)\.?$/i, '')
    .trim();
}

function emitterPromptFrom(prompt) {
  const subject = subjectFrom(prompt);
  return subject
    ? `Make a lot of variations of this particle sprite on one sheet: ${subject}. Each cell is a different still of the same sprite. Vary shape, pose, brightness, and silhouette. Keep the same subject, colour, and scale. Each still is one isolated sprite, centered, and readable at small size. Draw stills, not animation frames.`
    : 'Make a lot of variations of the described particle sprite on one sheet. Each cell is a different still of the same sprite. Vary shape, pose, brightness, and silhouette. Keep the same subject, colour, and scale. Each still is one isolated sprite, centered, and readable at small size. Draw stills, not animation frames.';
}

function flipbookPromptFrom(prompt) {
  const body = String(prompt || '').trim();
  const subject = subjectFrom(body);
  return subject
    ? `${body} Animate this as one continuous game particle flipbook: ${subject}. Keep the same effect, base, and scale in every frame. Draw a readable particle animation, not a sheet of unrelated pictures.`
    : body;
}

function preset(def) {
  const includeEmitters = def.includeEmitters !== false;
  const includeFlipbooks = def.includeFlipbooks === true;
  return Object.freeze({
    emitterLoop: true,
    flipbookLoop: true,
    ...def,
    emitterPrompt: def.emitterPrompt || emitterPromptFrom(def.prompt),
    flipbookPrompt: def.flipbookPrompt || flipbookPromptFrom(def.prompt),
    openArtKind: def.openArtKind || (includeFlipbooks ? 'flipbook' : 'emitter'),
    includeEmitters,
    includeFlipbooks,
  });
}

/** 60 shipped Visual FX samples, grouped for the generate dropdown. */
export const PARTICLE_FX_PROMPT_PRESETS = Object.freeze([
  preset({
    id: 'candle_flame',
    category: 'Fire',
    label: 'Candle Flame',
    hint: 'candle flame small warm',
    prompt: 'Small warm candle flame, soft orange core and faint smoke wisp, gentle flicker, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'torch_flame',
    category: 'Fire',
    label: 'Torch Flame',
    hint: 'torch flame fire smoke',
    prompt: 'Bright torch fire, tall orange flame with rising grey smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'campfire',
    category: 'Fire',
    label: 'Campfire',
    hint: 'campfire fire smoke',
    prompt: 'Layered campfire, hot base fire, flame tips, and light smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'floating_embers',
    category: 'Fire',
    label: 'Floating Embers',
    hint: 'floating embers orange slow',
    prompt: 'Slow drifting orange embers, small glowing sparks, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'magical_blue_flame',
    category: 'Fire',
    label: 'Magical Blue Flame',
    hint: 'magical blue flame sparks',
    prompt: 'Cool blue magical fire with spark accents. Flame tongues rise, split, curl, and snap in a chaotic flicker, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'oil_lamp',
    category: 'Fire',
    label: 'Oil Lamp',
    hint: 'oil lamp flame smoke',
    prompt: 'Soft flickering oil-lamp flame with faint smoke, warm glow, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'bonfire',
    category: 'Fire',
    label: 'Bonfire',
    hint: 'bonfire fire embers smoke',
    prompt: 'Large roaring bonfire, tall flames, flying embers, and smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'molten_lava',
    category: 'Fire',
    label: 'Molten Lava',
    hint: 'molten lava fire sparks',
    prompt: 'Bubbling molten lava surface, heat shimmer, sparks, and smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'phoenix_flame',
    category: 'Fire',
    label: 'Phoenix Flame',
    hint: 'phoenix flame fire ash',
    prompt: 'Golden-red phoenix fire with rising ash trails, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'forge_fire',
    category: 'Fire',
    label: 'Forge Fire',
    hint: 'forge fire sparks smoke',
    prompt: 'Intense forge fire, white-hot core, grinding sparks, and smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'match_strike',
    category: 'Fire',
    label: 'Match Strike',
    hint: 'match strike flare flame smoke',
    prompt: 'Match strike, brief flare, short flame, then smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'thin_smoke',
    category: 'Smoke and Gas',
    label: 'Thin Smoke',
    hint: 'thin smoke wispy',
    prompt: 'Light wispy smoke column, soft grey curls, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
  }),
  preset({
    id: 'heavy_smoke',
    category: 'Smoke and Gas',
    label: 'Heavy Smoke',
    hint: 'heavy smoke dense',
    prompt: 'Dense billowing smoke, thick grey plumes, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
  }),
  preset({
    id: 'poison_gas',
    category: 'Smoke and Gas',
    label: 'Looping Green Poisonous Gas',
    hint: 'poison gas green',
    prompt: 'Toxic green gas cloud with slow swirl and wisps, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'ground_mist',
    category: 'Smoke and Gas',
    label: 'Ground Mist',
    hint: 'ground mist fog',
    prompt: 'Low creeping fog along the ground, soft white-grey mist, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'steam',
    category: 'Smoke and Gas',
    label: 'Steam',
    hint: 'steam rising',
    prompt: 'Hot steam rising from a vent, white translucent vapor, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
  }),
  preset({
    id: 'chimney_smoke',
    category: 'Smoke and Gas',
    label: 'Chimney Smoke',
    hint: 'chimney smoke plume',
    prompt: 'Steady chimney smoke plume that drifts and expands, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'incense_smoke',
    category: 'Smoke and Gas',
    label: 'Incense Smoke',
    hint: 'incense smoke thin',
    prompt: 'Thin curling incense smoke ribbon, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
  }),
  preset({
    id: 'black_exhaust',
    category: 'Smoke and Gas',
    label: 'Black Exhaust',
    hint: 'black exhaust smoke thick',
    prompt: 'Thick diesel black exhaust blast, dense dark smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'acid_vapor',
    category: 'Smoke and Gas',
    label: 'Acid Vapor',
    hint: 'acid vapor green',
    prompt: 'Corrosive yellow-green acid vapor with drip sparkles, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'tear_gas',
    category: 'Smoke and Gas',
    label: 'Tear Gas',
    hint: 'tear gas smoke white',
    prompt: 'Expanding white-grey tear gas cloud, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'cigarette_smoke',
    category: 'Smoke and Gas',
    label: 'Cigarette Smoke',
    hint: 'cigarette smoke thin',
    prompt: 'Very fine cigarette smoke curl, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
  }),
  preset({
    id: 'blood_spray',
    category: 'Combat',
    label: 'Blood Spray',
    hint: 'blood spray red',
    prompt: 'Directional blood spray burst, red droplets, game VFX sprite, isolated on transparency',
    emitterLoop: false,
  }),
  preset({
    id: 'blood_mist',
    category: 'Combat',
    label: 'Blood Mist',
    hint: 'blood mist red lingering',
    prompt: 'Soft lingering blood mist after a hit, red haze, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'bullet_impact',
    category: 'Combat',
    label: 'Bullet Impact',
    hint: 'bullet impact dust sparks',
    prompt: 'Hard-surface bullet impact, dust puff and sparks, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'metal_sparks',
    category: 'Combat',
    label: 'Metal Sparks',
    hint: 'metal sparks grinding',
    prompt: 'Grinding metal sparks spray, hot orange-white streaks, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'muzzle_flash',
    category: 'Combat',
    label: 'Muzzle Flash',
    hint: 'muzzle flash smoke',
    prompt: 'Gun muzzle flash with smoke puff, bright yellow-white burst, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'explosion',
    category: 'Combat',
    label: 'Explosion',
    hint: 'explosion fire smoke debris',
    prompt: 'Layered explosion, flash, fireball, and debris sparks, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'dust_impact',
    category: 'Combat',
    label: 'Dust Impact',
    hint: 'dust impact ground puff',
    prompt: 'Ground dust puff on a heavy landing, tan dust cloud, game VFX sprite, isolated on transparency',
    emitterLoop: false,
  }),
  preset({
    id: 'sword_slash',
    category: 'Combat',
    label: 'Sword Slash',
    hint: 'sword slash arc sparks',
    prompt: 'Fast sword slash arc with spark accents, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'shield_block',
    category: 'Combat',
    label: 'Shield Block',
    hint: 'shield block flash sparks',
    prompt: 'Shield impact flash with ringing sparks and shock ring, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'rocket_trail',
    category: 'Combat',
    label: 'Rocket Trail',
    hint: 'rocket trail fire smoke',
    prompt: 'Rocket exhaust trail with fire and smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'grenade_pop',
    category: 'Combat',
    label: 'Grenade Pop',
    hint: 'grenade pop flash smoke debris',
    prompt: 'Grenade pop, flash, smoke bloom, and debris, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'critical_hit',
    category: 'Combat',
    label: 'Critical Hit',
    hint: 'critical hit gold flash stars',
    prompt: 'Critical hit starburst with gold flash, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'arrow_impact',
    category: 'Combat',
    label: 'Arrow Impact',
    hint: 'arrow impact dust chips',
    prompt: 'Arrow hit, wood chips and dust puff, game VFX sprite, isolated on transparency',
    emitterLoop: false,
  }),
  preset({
    id: 'healing_aura',
    category: 'Magic',
    label: 'Healing Aura',
    hint: 'healing aura green motes rising',
    prompt: 'Soft green healing motes, small glowing particles, gentle rising aura, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'arcane_energy',
    category: 'Magic',
    label: 'Arcane Energy',
    hint: 'arcane energy violet magic',
    prompt: 'Swirling violet arcane energy, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'dark_magic',
    category: 'Magic',
    label: 'Dark Magic',
    hint: 'dark magic purple sparks',
    prompt: 'Shadowy purple-black magic tendrils with violet sparks, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'projectile_trail',
    category: 'Magic',
    label: 'Magical Projectile Trail',
    hint: 'magical projectile trail magic fast',
    prompt: 'Fast magical projectile trail, glowing streak particles, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'portal',
    category: 'Magic',
    label: 'Portal',
    hint: 'portal magic swirl',
    prompt: 'Spinning portal ring with inner swirl, cyan-blue magic, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'electrical_burst',
    category: 'Magic',
    label: 'Electrical Burst',
    hint: 'electrical burst lightning sparks',
    prompt: 'Crackling electric burst, branching blue-white lightning, expanding flash, game VFX, isolated on transparency',
    includeEmitters: false,
    includeFlipbooks: true,
    flipbookLoop: false,
  }),
  preset({
    id: 'holy_light',
    category: 'Magic',
    label: 'Holy Light',
    hint: 'holy light gold motes',
    prompt: 'Descending holy light pillar with golden motes and ground ring, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'ice_burst',
    category: 'Magic',
    label: 'Ice Burst',
    hint: 'ice burst shards mist',
    prompt: 'Frozen crystal shatter with cold mist and blue glow, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'fireball_cast',
    category: 'Magic',
    label: 'Fireball Cast',
    hint: 'fireball cast fire sparks',
    prompt: 'Charging fireball orb, swirling orange-red flame shell around a bright core, small sparks, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'necrotic_aura',
    category: 'Magic',
    label: 'Necrotic Aura',
    hint: 'necrotic aura green dark',
    prompt: 'Sickly green-black necrotic aura with bone dust, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'teleport_vanish',
    category: 'Magic',
    label: 'Teleport Vanish',
    hint: 'teleport vanish swirl flash sparks',
    prompt: 'Character teleport vanish, swirl collapse and flash, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
  preset({
    id: 'enchant_sparkles',
    category: 'Magic',
    label: 'Enchant Sparkles',
    hint: 'enchant sparkles magic',
    prompt: 'Soft enchantment sparkles orbiting, gold-white glints, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'rain',
    category: 'Environment',
    label: 'Rain',
    hint: 'rain falling',
    prompt: 'Steady rain streaks, thin falling droplets, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'snow',
    category: 'Environment',
    label: 'Snow',
    hint: 'snow falling',
    prompt: 'Gentle falling snowflakes, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'falling_ash',
    category: 'Environment',
    label: 'Falling Ash',
    hint: 'falling ash dark',
    prompt: 'Dark ash flakes drifting down, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'floating_dust',
    category: 'Environment',
    label: 'Floating Dust',
    hint: 'floating dust motes slow',
    prompt: 'Subtle indoor dust motes in a light beam, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'fireflies',
    category: 'Environment',
    label: 'Fireflies',
    hint: 'fireflies glow',
    prompt: 'Twinkling fireflies at dusk, small yellow-green lights, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'water_spray',
    category: 'Environment',
    label: 'Water Spray',
    hint: 'water spray fountain',
    prompt: 'Fountain water spray, clear droplets, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'rising_bubbles',
    category: 'Environment',
    label: 'Rising Bubbles',
    hint: 'rising bubbles underwater',
    prompt: 'Underwater rising bubbles, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'falling_leaves',
    category: 'Environment',
    label: 'Falling Leaves',
    hint: 'falling leaves autumn',
    prompt: 'Autumn leaves drifting down with tumble, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'sandstorm',
    category: 'Environment',
    label: 'Sandstorm',
    hint: 'sandstorm dust blowing',
    prompt: 'Blowing sandstorm sheet across the ground with grit, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'fountain_mist',
    category: 'Environment',
    label: 'Fountain Mist',
    hint: 'fountain mist water droplets',
    prompt: 'Soft mist halo around a fountain splash with droplets, game VFX, isolated on transparency',
    includeFlipbooks: true,
  }),
  preset({
    id: 'confetti',
    category: 'Environment',
    label: 'Confetti Burst',
    hint: 'confetti burst multicolored',
    prompt: 'Celebration confetti burst in mixed colors, game VFX sprite, isolated on transparency',
    emitterLoop: false,
  }),
  preset({
    id: 'cherry_blossoms',
    category: 'Environment',
    label: 'Cherry Blossoms',
    hint: 'cherry blossoms pink petals',
    prompt: 'Pink cherry blossom petals drifting in a breeze, game VFX sprite, isolated on transparency',
  }),
  preset({
    id: 'lightning_strike',
    category: 'Environment',
    label: 'Lightning Strike',
    hint: 'lightning strike flash sparks smoke',
    prompt: 'Lightning strike flash with residual sparks and smoke, game VFX, isolated on transparency',
    includeFlipbooks: true,
    emitterLoop: false,
    flipbookLoop: false,
  }),
]);

const PRESET_BY_ID = new Map(PARTICLE_FX_PROMPT_PRESETS.map((row) => [row.id, row]));

export function getParticleFxPromptPreset(id) {
  return PRESET_BY_ID.get(String(id || '')) || null;
}

export function particleFxPromptPresetsByCategory(category) {
  return PARTICLE_FX_PROMPT_PRESETS.filter((row) => row.category === category);
}

/** Two Visual FX dropdowns: Emitter stills sheets, then Flipbook animation sheets. */
export const PARTICLE_FX_OPENART_PRESET_GROUPS = Object.freeze([
  Object.freeze({ kind: 'emitter', label: 'Emitters' }),
  Object.freeze({ kind: 'flipbook', label: 'Flipbook' }),
]);

export function particleFxPromptPresetChoiceValue(kind, id) {
  return `${kind}:${id}`;
}

export function parseParticleFxPromptPresetChoice(value) {
  const text = String(value || '');
  const split = text.indexOf(':');
  if (split < 1) return null;
  const kind = text.slice(0, split);
  const id = text.slice(split + 1);
  if (kind !== 'emitter' && kind !== 'flipbook') return null;
  const preset = getParticleFxPromptPreset(id);
  if (!preset) return null;
  return { kind, id, preset };
}

export function particleFxPromptPresetChoices(kind = null) {
  const groups = [];
  const wanted = PARTICLE_FX_OPENART_PRESET_GROUPS.filter((group) => !kind || group.kind === kind);
  for (const group of wanted) {
    for (const category of PARTICLE_FX_PROMPT_CATEGORIES) {
      const rows = particleFxPromptPresetsByCategory(category);
      if (!rows.length) continue;
      groups.push({
        kind: group.kind,
        label: category,
        rows,
      });
    }
  }
  return groups;
}

/**
 * Fill Hint and OpenArt Prompt from a preset, using the current type and Loop boxes.
 * @param {object|null} preset
 * @param {{ includeEmitters?: boolean, includeFlipbooks?: boolean, emitterLoop?: boolean, flipbookLoop?: boolean, openArtKind?: 'emitter'|'flipbook', blackAndWhite?: boolean, style?: string }} [flags]
 */
export function composeParticleFxPromptPreset(preset, flags = {}) {
  if (!preset) return { hint: '', prompt: '' };
  const includeEmitters = flags.includeEmitters ?? preset.includeEmitters;
  const includeFlipbooks = flags.includeFlipbooks ?? preset.includeFlipbooks;
  const emitterLoop = flags.emitterLoop ?? preset.emitterLoop;
  const flipbookLoop = flags.flipbookLoop ?? preset.flipbookLoop;
  const blackAndWhite = flags.blackAndWhite === true;
  const { chaos, size, style } = normalizeOpenArtGenerationSliders({
    chaos: flags.chaos ?? OPENART_GENERATION_SLIDERS.chaos,
    size: flags.size ?? OPENART_GENERATION_SLIDERS.size,
    style: flags.style,
  });
  const openArtKind = flags.openArtKind || preset.openArtKind || (includeFlipbooks ? 'flipbook' : 'emitter');
  const hintBits = [String(preset.hint || '').trim()].filter(Boolean);
  if (includeEmitters) {
    hintBits.push(emitterLoop !== false ? 'emitter looping' : 'emitter burst');
  }
  if (includeFlipbooks) {
    hintBits.push(flipbookLoop !== false ? 'flipbook looping' : 'flipbook one-shot');
  }
  const promptBits = [];
  const flicker = chaos >= 160
    ? 'wild flicker'
    : chaos >= 120
      ? 'chaotic flicker'
      : chaos >= 80
        ? 'lively flicker'
        : chaos >= 40
          ? 'moderate flicker'
          : 'calm flicker';
  const subjectForChaos = (text) => String(text || '').trim().replace(/chaotic flicker/gi, flicker);
  if (openArtKind === 'flipbook') {
    promptBits.push(subjectForChaos(preset.flipbookPrompt || preset.prompt));
    promptBits.push(particleOpenArtLoopConstraint('flipbook', flipbookLoop, chaos));
  } else {
    promptBits.push(subjectForChaos(preset.emitterPrompt || preset.prompt));
    promptBits.push(particleOpenArtChaosConstraint('sprite', chaos));
  }
  promptBits.push(particleOpenArtSizeConstraint(size));
  if (blackAndWhite) promptBits.push(OPENART_BLACK_AND_WHITE_CONSTRAINT);
  const styleLine = particleOpenArtStyleConstraint(style);
  if (styleLine) promptBits.push(styleLine);
  return {
    hint: hintBits.join(' '),
    prompt: promptBits.filter(Boolean).join(' '),
  };
}
