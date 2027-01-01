/**
 * World Settings AI: sparse patches only — applied via existing SetWorld* commands.
 * Covers every editable World Settings control. Actor lights stay outside this panel.
 */

import { extractJsonObject } from '../../core/aiPromptText.js';
import { isEnvironmentMapAsset } from '../../assets/AssetRegistry.js';
import {
  DEFAULT_WORLD_SCENE,
  WORLD_BACKGROUND_TYPES,
  WORLD_FOG_TYPES,
  WORLD_FOG_VOLUMETRIC_STEPS,
  WORLD_OUTPUT_COLOR_SPACES,
  WORLD_SHADOW_MAP_TYPES,
  WORLD_TONE_MAPPINGS,
  mergeWorldPlay,
  migrateLegacyWorldAmbient,
  normalizeWorldAmbient,
  normalizeWorldFog,
  normalizeWorldPlay,
  normalizeWorldRenderer,
  normalizeWorldScene,
} from '../../core/World.js';
import { PLAY_CONTROLLER_IDS } from '../../core/worldPlay.js';
import {
  EFFECT_DEFINITIONS,
  EFFECT_ORDER,
} from '../../core/postprocessing/effectRegistry.js';
import {
  mergePostProcessing,
  normalizePostProcessing,
} from '../../core/postprocessing/postProcessingState.js';

/** Conservative local-model budget. gpt-4o-mini is far larger; Ollama often sits near 8k. */
export const WORLD_AI_CONTEXT_CHAR_BUDGET = 24000;

const PLAY_TOP_KEYS = new Set([
  'controller', 'moveSpeed', 'lookSensitivity', 'invertY',
  'songAssetId', 'songLoop', 'firstPerson', 'thirdPerson', 'isometric',
]);
const PLAY_FP_KEYS = new Set(['eyeHeight', 'fov', 'motion']);
const PLAY_TP_KEYS = new Set([
  'boomLength', 'boomHeight', 'shoulderOffset', 'boomLag', 'pitchMin', 'pitchMax', 'fov', 'collision',
]);
const PLAY_ISO_KEYS = new Set([
  'distance', 'pitchDegrees', 'yawDegrees', 'orthographic', 'orthoSize', 'yawOrbit',
]);
const GUN_LAG_KEYS = new Set([
  'enabled', 'horizontal', 'vertical', 'rotation', 'maxDisplacement', 'maxRotation', 'recovery', 'overshoot',
]);
const HEAD_BOB_KEYS = new Set(['enabled', 'horizontal', 'vertical', 'frequency', 'smoothing']);
const AMBIENT_KEYS = new Set(['color', 'intensity', 'playIntensity']);
const SCENE_KEYS = new Set([
  'background', 'backgroundIntensity', 'backgroundBlurriness', 'backgroundType', 'backgroundRotation',
  'environmentAssetId', 'skyboxAssetId', 'skyboxRotation', 'skyboxOffset', 'skyboxSkyOffset',
  'skyboxTopFade', 'skyboxBottomFade', 'environmentIntensity', 'environmentRotation',
  'lightProbeEnabled', 'lightProbeIntensity', 'sky', 'groundedSkybox', 'fog',
]);
const SKY_KEYS = new Set([
  'turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'elevation', 'azimuth', 'scale',
  'horizonColor', 'zenithColor', 'tintStrength', 'sunSize',
]);
const GROUNDED_KEYS = new Set(['enabled', 'height', 'radius']);
const FOG_KEYS = new Set(Object.keys(DEFAULT_WORLD_SCENE.fog));
const RENDERER_KEYS = new Set([
  'toneMapping', 'toneMappingExposure', 'shadowMapEnabled', 'shadowMapType', 'outputColorSpace',
]);
const POST_KEYS = new Set(['enabled', 'multisampling', 'effects']);

const EFFECT_ALIASES = Object.freeze({
  lightshafts: 'godRays',
  lightShafts: 'godRays',
  'light shafts': 'godRays',
  'god rays': 'godRays',
  godrays: 'godRays',
  sunshafts: 'godRays',
  'sun shafts': 'godRays',
  volumetricrays: 'godRays',
  bloom: 'bloom',
  ssao: 'ssao',
  ssr: 'ssr',
});

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pickKeys(source, allowed, unsupported, prefix) {
  const out = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
  for (const [key, value] of Object.entries(source)) {
    if (allowed.has(key)) out[key] = value;
    else unsupported.push(`${prefix}.${key} is not a World Settings control`);
  }
  return out;
}

function compactPairs(entries) {
  return (entries || [])
    .filter((entry) => entry?.id)
    .map((entry) => [entry.id, entry.name || entry.id]);
}

function catalogFromWorld({ world, registry } = {}) {
  const assets = Array.isArray(registry?.assets) ? registry.assets : [];
  const byKind = (kind) => assets.filter((asset) => asset?.kind === kind);
  const textures = byKind('texture');
  const actors = Array.isArray(world?.actors) ? world.actors : [];
  return {
    skyboxes: compactPairs(byKind('skybox')),
    environmentMaps: compactPairs(textures.filter(isEnvironmentMapAsset)),
    songs: compactPairs(byKind('audio')),
    textures: compactPairs(textures),
    controllers: compactPairs(byKind('controller')),
    lights: actors
      .filter((actor) => actor?.getComponent?.('Light'))
      .map((actor) => ({
        id: actor.id,
        name: actor.name || actor.id,
        type: actor.getComponent('Light')?.lightType || 'point',
      })),
    actors: actors.map((actor) => [actor.id, actor.name || actor.id]),
  };
}

function settingsSnapshot(world) {
  return {
    play: normalizeWorldPlay(world?.play),
    ambient: normalizeWorldAmbient(world?.ambient),
    scene: normalizeWorldScene(world?.scene),
    renderer: normalizeWorldRenderer(world?.renderer),
    post: normalizePostProcessing(world?.postProcessing),
  };
}

function effectSchemaLines() {
  return EFFECT_ORDER
    .filter((id) => EFFECT_DEFINITIONS[id]?.authority !== 'world')
    .map((id) => {
      const def = EFFECT_DEFINITIONS[id];
      const params = (def.params || []).map((param) => {
        if (param.type === 'number') return `${param.key}:${param.min}..${param.max}`;
        if (param.type === 'enum') return `${param.key}:${(param.options || []).map((o) => o.value).join('|')}`;
        return `${param.key}:${param.type}`;
      });
      return `${id} (${def.label}) enabled, ${params.join(', ')}`;
    })
    .join('; ');
}

export const WORLD_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (no markdown) with optional sparse patches and an optional unsupported array:
{
  "play": { controller, moveSpeed, lookSensitivity, invertY, songAssetId, songLoop, firstPerson, thirdPerson, isometric },
  "ambient": { color, intensity, playIntensity },
  "scene": { skyboxAssetId, skyboxRotation, skyboxOffset, skyboxSkyOffset, skyboxTopFade, skyboxBottomFade, background, backgroundType, backgroundIntensity, backgroundBlurriness, backgroundRotation, environmentAssetId, environmentIntensity, environmentRotation, lightProbeEnabled, lightProbeIntensity, sky, groundedSkybox, fog },
  "renderer": { toneMapping, toneMappingExposure, shadowMapEnabled, shadowMapType, outputColorSpace },
  "post": { enabled, multisampling, effects: { bloom, godRays, ... } },
  "unsupported": ["plain-language requests this panel cannot do"]
}
Use only these saved keys. Fog on/off is scene.fog.type none|linear|exp2. Fog distances are editor units (100 = 1 m). Exposure is renderer.toneMappingExposure 0..4. Ambient Edit/Play intensity 0..4. Shadows are renderer.shadowMapEnabled and shadowMapType Basic|PCF|VSM.
Terminology: light shafts / sun shafts through openings = scene.fog volumetric on plus volumetricLight on, with volumetricLightIntensity. God rays / volumetric rays looking at the sun = post.effects.godRays. Atmospheric haze = scene.fog (and mist when the request asks for visible haze). Darker = lower exposure, ambient, environment/background intensity as needed. Maintain shadowed visibility = keep or raise ambient play/edit fill rather than crushing it to black.
God rays need post.enabled true and an existing directional/spot/point lightActorId from catalogs.lights. Do not create or move actors. Omit unchanged fields, including Play / Camera and Song unless the request is about movement, camera, or music. List actor lights, file import, other panels, and read-only Level/Editor fields in unsupported.
Post effects: ${effectSchemaLines()}
`.trim();

/**
 * Compact current settings plus catalogs. Drops bulky catalogs only when the
 * request would otherwise overflow the local-model character budget.
 */
export function buildWorldAiContext({ world, registry, prompt = '' } = {}) {
  const catalog = catalogFromWorld({ world, registry });
  const settings = settingsSnapshot(world);
  const full = { settings, catalogs: catalog };
  const encoded = JSON.stringify(full);
  const promptChars = String(prompt || '').length + WORLD_AI_SCHEMA_SUMMARY.length + 400;
  if (encoded.length + promptChars <= WORLD_AI_CONTEXT_CHAR_BUDGET) {
    return { ...full, truncated: false };
  }
  const assignedTextures = [
    settings.scene.environmentAssetId,
    settings.post.effects?.lut?.textureAssetId,
    settings.post.effects?.textureOverlay?.textureAssetId,
  ].filter(Boolean);
  const reduced = {
    settings,
    catalogs: {
      ...catalog,
      textures: catalog.textures.filter(([id]) => assignedTextures.includes(id)),
      actors: catalog.lights.map((light) => [light.id, light.name]),
    },
    truncated: true,
    truncationNote: 'Texture and non-light actor catalogs were shortened to fit the request. Keep current ids unless the prompt names a remaining catalog entry.',
  };
  return reduced;
}

export function worldAiMessagesTooLarge(messages) {
  const chars = (messages || []).reduce((sum, msg) => sum + String(msg?.content || '').length, 0);
  return chars > WORLD_AI_CONTEXT_CHAR_BUDGET + 2000;
}

/**
 * @param {{ prompt: string, worldSummary?: object, refine?: boolean }} opts
 */
export function buildWorldAiMessages({ prompt, worldSummary = null, refine = false } = {}) {
  const context = worldSummary?.settings
    ? worldSummary
    : buildWorldAiContext({
      world: worldSummary,
      registry: worldSummary?.registry,
      prompt,
    });
  const system = [
    'You are a BloodBound World Settings assistant.',
    WORLD_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (context) {
    parts.push('Edit these world settings. Return a sparse patch with only the fields the request asks to change:');
    parts.push(JSON.stringify(context));
  }
  if (refine) parts.push('Refine: change only what the prompt asks.');
  parts.push(String(prompt || '').trim() || 'Slightly warmer ambient light.');
  parts.push('Respond with JSON only.');
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: parts.join('\n\n') },
  ];
  if (worldAiMessagesTooLarge(messages)) {
    throw new Error('World Settings AI request is too large after shortening catalogs.');
  }
  return messages;
}

function rewriteAliases(parsed) {
  const next = { ...parsed };
  if (parsed.postProcessing && !parsed.post) next.post = parsed.postProcessing;
  if (parsed.renderer && typeof parsed.renderer === 'object') {
    const renderer = { ...parsed.renderer };
    if (renderer.exposure != null && renderer.toneMappingExposure == null) {
      renderer.toneMappingExposure = renderer.exposure;
    }
    if (typeof renderer.shadows === 'boolean' && renderer.shadowMapEnabled == null) {
      renderer.shadowMapEnabled = renderer.shadows;
    }
    delete renderer.exposure;
    delete renderer.shadows;
    next.renderer = renderer;
  }
  if (parsed.scene && typeof parsed.scene === 'object') {
    const scene = { ...parsed.scene };
    if (scene.background && typeof scene.background === 'object') {
      if (scene.background.color && typeof scene.background.color === 'string') {
        scene.background = scene.background.color;
      }
      if (WORLD_BACKGROUND_TYPES.includes(scene.background?.type) && !scene.backgroundType) {
        scene.backgroundType = scene.background.type;
      }
    }
    if (scene.fog && typeof scene.fog === 'object') {
      const fog = { ...scene.fog };
      if (typeof fog.enabled === 'boolean' && fog.type == null) {
        fog.type = fog.enabled ? 'linear' : 'none';
      }
      delete fog.enabled;
      scene.fog = fog;
    }
    if (scene.haze && typeof scene.haze === 'object' && !scene.fog) scene.fog = scene.haze;
    if (scene.atmosphericHaze && typeof scene.atmosphericHaze === 'object' && !scene.fog) {
      scene.fog = scene.atmosphericHaze;
    }
    delete scene.haze;
    delete scene.atmosphericHaze;
    next.scene = scene;
  }
  const post = next.post && typeof next.post === 'object' ? { ...next.post } : null;
  if (post?.effects && typeof post.effects === 'object') {
    const effects = { ...post.effects };
    for (const [key, value] of Object.entries(post.effects)) {
      const alias = EFFECT_ALIASES[key] || EFFECT_ALIASES[String(key).toLowerCase()];
      if (alias && !effects[alias]) effects[alias] = value;
      if (alias && alias !== key) delete effects[key];
    }
    post.effects = effects;
    next.post = post;
  }
  if (parsed.lightShafts && !next.post?.effects?.godRays) {
    next.post = { ...(next.post || {}), effects: { ...(next.post?.effects || {}), godRays: parsed.lightShafts } };
  }
  if (parsed.godRays && !next.post?.effects?.godRays) {
    next.post = { ...(next.post || {}), effects: { ...(next.post?.effects || {}), godRays: parsed.godRays } };
  }
  return next;
}

function sanitizePlay(raw, unsupported) {
  const play = pickKeys(raw, PLAY_TOP_KEYS, unsupported, 'play');
  if (play.firstPerson) {
    play.firstPerson = pickKeys(play.firstPerson, PLAY_FP_KEYS, unsupported, 'play.firstPerson');
    if (play.firstPerson.motion) {
      const motion = {};
      if (play.firstPerson.motion.gunLag) {
        motion.gunLag = pickKeys(play.firstPerson.motion.gunLag, GUN_LAG_KEYS, unsupported, 'play.firstPerson.motion.gunLag');
      }
      if (play.firstPerson.motion.headBob) {
        motion.headBob = pickKeys(play.firstPerson.motion.headBob, HEAD_BOB_KEYS, unsupported, 'play.firstPerson.motion.headBob');
      }
      play.firstPerson.motion = motion;
    }
  }
  if (play.thirdPerson) {
    play.thirdPerson = pickKeys(play.thirdPerson, PLAY_TP_KEYS, unsupported, 'play.thirdPerson');
  }
  if (play.isometric) {
    play.isometric = pickKeys(play.isometric, PLAY_ISO_KEYS, unsupported, 'play.isometric');
  }
  if (play.controller && !PLAY_CONTROLLER_IDS.includes(play.controller)) {
    unsupported.push(`play.controller ${play.controller} is not a World Settings controller`);
    delete play.controller;
  }
  return play;
}

function sanitizeScene(raw, unsupported) {
  const scene = pickKeys(raw, SCENE_KEYS, unsupported, 'scene');
  if (scene.sky) scene.sky = pickKeys(scene.sky, SKY_KEYS, unsupported, 'scene.sky');
  if (scene.groundedSkybox) {
    scene.groundedSkybox = pickKeys(scene.groundedSkybox, GROUNDED_KEYS, unsupported, 'scene.groundedSkybox');
  }
  if (scene.fog) scene.fog = pickKeys(scene.fog, FOG_KEYS, unsupported, 'scene.fog');
  if (scene.backgroundType && !WORLD_BACKGROUND_TYPES.includes(scene.backgroundType)) {
    unsupported.push(`scene.backgroundType ${scene.backgroundType} is not valid`);
    delete scene.backgroundType;
  }
  if (scene.fog?.type && !WORLD_FOG_TYPES.includes(scene.fog.type) && scene.fog.type !== 'off') {
    unsupported.push(`scene.fog.type ${scene.fog.type} is not valid`);
    delete scene.fog.type;
  }
  if (scene.fog?.type === 'off') scene.fog.type = 'none';
  if (scene.fog?.volumetricSteps != null
    && !WORLD_FOG_VOLUMETRIC_STEPS.includes(Math.round(Number(scene.fog.volumetricSteps)))) {
    unsupported.push('scene.fog.volumetricSteps must be 8, 12, or 16');
    delete scene.fog.volumetricSteps;
  }
  return scene;
}

function sanitizePost(raw, unsupported) {
  const post = pickKeys(raw, POST_KEYS, unsupported, 'post');
  if (!post.effects || typeof post.effects !== 'object') return post;
  const effects = {};
  for (const [id, patch] of Object.entries(post.effects)) {
    const def = EFFECT_DEFINITIONS[id];
    if (!def || def.authority === 'world') {
      unsupported.push(`post.effects.${id} is not an editable World Settings effect`);
      continue;
    }
    const allowed = new Set(['enabled', ...(def.params || []).map((param) => param.key)]);
    effects[id] = pickKeys(patch, allowed, unsupported, `post.effects.${id}`);
  }
  post.effects = effects;
  return post;
}

function assetExists(catalog, listName, id) {
  if (id == null || id === '') return true;
  return (catalog?.[listName] || []).some((entry) => (Array.isArray(entry) ? entry[0] : entry.id) === id);
}

function validateRefs(patch, catalog, unsupported) {
  const scene = patch.scene;
  if (scene?.skyboxAssetId && !assetExists(catalog, 'skyboxes', scene.skyboxAssetId)) {
    unsupported.push(`Skybox ${scene.skyboxAssetId} is missing or not a skybox`);
    delete scene.skyboxAssetId;
  }
  if (scene?.environmentAssetId && !assetExists(catalog, 'environmentMaps', scene.environmentAssetId)) {
    unsupported.push(`Environment map ${scene.environmentAssetId} is missing or not an environment map`);
    delete scene.environmentAssetId;
  }
  if (patch.play?.songAssetId && !assetExists(catalog, 'songs', patch.play.songAssetId)) {
    unsupported.push(`Song ${patch.play.songAssetId} is missing or not an audio asset`);
    delete patch.play.songAssetId;
  }
  const effects = patch.post?.effects || {};
  for (const [id, state] of Object.entries(effects)) {
    if (state.textureAssetId && !assetExists(catalog, 'textures', state.textureAssetId)) {
      unsupported.push(`Texture ${state.textureAssetId} for ${id} is missing or not a texture`);
      delete state.textureAssetId;
    }
    if (state.lightActorId) {
      const light = (catalog?.lights || []).find((entry) => entry.id === state.lightActorId);
      if (!light) {
        unsupported.push(`Light actor ${state.lightActorId} is missing or is not a light`);
        delete state.lightActorId;
      }
    }
    if (Array.isArray(state.actorIds)) {
      const known = new Set((catalog?.actors || []).map((entry) => (Array.isArray(entry) ? entry[0] : entry)));
      const kept = state.actorIds.filter((actorId) => known.has(actorId));
      if (kept.length !== state.actorIds.length) {
        unsupported.push(`Some ${id} actor ids are missing from this level`);
      }
      state.actorIds = kept;
    }
  }
}

function applyPanelLimits(after) {
  after.ambient.intensity = clamp(after.ambient.intensity, 0, 4, after.ambient.intensity);
  after.ambient.playIntensity = clamp(after.ambient.playIntensity, 0, 4, after.ambient.playIntensity);
  after.scene.backgroundIntensity = clamp(after.scene.backgroundIntensity, 0, 4, after.scene.backgroundIntensity);
  after.scene.environmentIntensity = clamp(after.scene.environmentIntensity, 0, 8, after.scene.environmentIntensity);
  after.scene.lightProbeIntensity = clamp(after.scene.lightProbeIntensity, 0, 8, after.scene.lightProbeIntensity);
  after.scene.fog.density = clamp(after.scene.fog.density, 0, 1, after.scene.fog.density);
  after.scene.fog.volumetricLightIntensity = clamp(
    after.scene.fog.volumetricLightIntensity,
    0,
    4,
    after.scene.fog.volumetricLightIntensity,
  );
  after.renderer.toneMappingExposure = clamp(after.renderer.toneMappingExposure, 0, 4, after.renderer.toneMappingExposure);
  return after;
}

function mergeScene(base, partial) {
  return normalizeWorldScene({
    ...base,
    ...partial,
    fog: normalizeWorldFog({
      ...base.fog,
      ...(partial?.fog && typeof partial.fog === 'object' ? partial.fog : {}),
    }),
    sky: {
      ...base.sky,
      ...(partial?.sky && typeof partial.sky === 'object' ? partial.sky : {}),
    },
    groundedSkybox: {
      ...base.groundedSkybox,
      ...(partial?.groundedSkybox && typeof partial.groundedSkybox === 'object'
        ? partial.groundedSkybox
        : {}),
    },
    backgroundRotation: {
      ...base.backgroundRotation,
      ...(partial?.backgroundRotation && typeof partial.backgroundRotation === 'object'
        ? partial.backgroundRotation
        : {}),
    },
    environmentRotation: {
      ...base.environmentRotation,
      ...(partial?.environmentRotation && typeof partial.environmentRotation === 'object'
        ? partial.environmentRotation
        : {}),
    },
  });
}

/**
 * Build the after-state for a validated sparse patch. Unmentioned nested fields stay.
 */
export function planWorldAiApply(world, patch) {
  const before = {
    play: normalizeWorldPlay(world?.play),
    ambient: migrateLegacyWorldAmbient(world?.ambient),
    scene: normalizeWorldScene(world?.scene),
    renderer: normalizeWorldRenderer(world?.renderer),
    post: normalizePostProcessing(world?.postProcessing),
  };
  const playPatch = { ...(patch.play || {}) };
  if (playPatch.controller && playPatch.controller !== before.play.controller && playPatch.controllerAssetId == null) {
    playPatch.controllerAssetId = '';
  }
  const after = applyPanelLimits({
    play: patch.play ? mergeWorldPlay(before.play, playPatch) : before.play,
    ambient: patch.ambient
      ? normalizeWorldAmbient({ ...before.ambient, ...patch.ambient })
      : normalizeWorldAmbient(before.ambient),
    scene: patch.scene ? mergeScene(before.scene, patch.scene) : before.scene,
    renderer: patch.renderer
      ? normalizeWorldRenderer({ ...before.renderer, ...patch.renderer })
      : before.renderer,
    post: patch.post ? mergePostProcessing(before.post, patch.post) : before.post,
  });
  return { before, after };
}

function promptUnsupported(prompt) {
  const text = String(prompt || '').toLowerCase();
  const notes = [];
  if (/\b(spread|move|reposition|place|add|create)\b.{0,40}\b(light|lights|lamp|sun)\b/.test(text)
    || /\b(light|lights)\b.{0,20}\b(spread|apart|around)\b/.test(text)) {
    notes.push('Moving or creating light actors is outside World Settings');
  }
  if (/\b(import|upload)\b.{0,30}\b(hdr|hdri|file|texture|skybox)\b/.test(text)) {
    notes.push('File import is outside World Settings AI');
  }
  return notes;
}

function looksTruncated(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return false;
  const start = text.indexOf('{');
  if (start < 0) return false;
  let depth = 0;
  for (const ch of text.slice(start)) {
    if (ch === '{') depth += 1;
    if (ch === '}') depth -= 1;
  }
  return depth !== 0;
}

/**
 * @param {string} rawText
 * @param {{ prompt?: string, world?: object, registry?: object, catalog?: object }} [ctx]
 */
export function parseAndValidateWorldAi(rawText, ctx = {}) {
  if (looksTruncated(rawText)) {
    return { ok: false, error: 'Model reply was truncated before the World Settings patch finished' };
  }
  const parsed = extractJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Model did not return a world patch JSON object' };
  }
  const blob = JSON.stringify(parsed);
  if (/\bfunction\b|\bTHREE\b|\bimport\s+/.test(blob)) {
    return { ok: false, error: 'Rejected unsafe world patch' };
  }

  const rewritten = rewriteAliases(parsed);
  const unsupported = [];
  if (Array.isArray(rewritten.unsupported)) {
    for (const note of rewritten.unsupported) {
      if (typeof note === 'string' && note.trim()) unsupported.push(note.trim());
    }
  }
  unsupported.push(...promptUnsupported(ctx.prompt));

  const catalog = ctx.catalog || catalogFromWorld({ world: ctx.world, registry: ctx.registry });
  /** @type {Record<string, object>} */
  const value = { unsupported: [...new Set(unsupported)] };
  if (rewritten.play && typeof rewritten.play === 'object') {
    const play = sanitizePlay(rewritten.play, value.unsupported);
    if (Object.keys(play).length) value.play = play;
  }
  if (rewritten.ambient && typeof rewritten.ambient === 'object') {
    const ambient = pickKeys(rewritten.ambient, AMBIENT_KEYS, value.unsupported, 'ambient');
    if (Object.keys(ambient).length) value.ambient = ambient;
  }
  if (rewritten.scene && typeof rewritten.scene === 'object') {
    const scene = sanitizeScene(rewritten.scene, value.unsupported);
    if (Object.keys(scene).length) value.scene = scene;
  }
  if (rewritten.renderer && typeof rewritten.renderer === 'object') {
    const renderer = pickKeys(rewritten.renderer, RENDERER_KEYS, value.unsupported, 'renderer');
    if (renderer.toneMapping && !WORLD_TONE_MAPPINGS.includes(renderer.toneMapping)) {
      value.unsupported.push(`renderer.toneMapping ${renderer.toneMapping} is not valid`);
      delete renderer.toneMapping;
    }
    if (renderer.shadowMapType && !WORLD_SHADOW_MAP_TYPES.includes(renderer.shadowMapType)
      && renderer.shadowMapType !== 'PCFSoft') {
      value.unsupported.push(`renderer.shadowMapType ${renderer.shadowMapType} is not valid`);
      delete renderer.shadowMapType;
    }
    if (renderer.outputColorSpace && !WORLD_OUTPUT_COLOR_SPACES.includes(renderer.outputColorSpace)) {
      value.unsupported.push(`renderer.outputColorSpace ${renderer.outputColorSpace} is not valid`);
      delete renderer.outputColorSpace;
    }
    if (Object.keys(renderer).length) value.renderer = renderer;
  }
  if (rewritten.post && typeof rewritten.post === 'object') {
    const post = sanitizePost(rewritten.post, value.unsupported);
    if (Object.keys(post).length) value.post = post;
  }

  validateRefs(value, catalog, value.unsupported);

  if (value.post && Object.values(value.post.effects || {}).some((state) => state?.enabled === true)) {
    value.post.enabled = true;
  }
  if (value.scene?.fog?.volumetricLight === true) {
    value.scene.fog.volumetric = true;
    const currentFogType = ctx.world?.scene?.fog?.type;
    if (value.scene.fog.type == null && (!currentFogType || currentFogType === 'none')) {
      value.scene.fog.type = 'linear';
    }
  }

  const godRays = value.post?.effects?.godRays;
  if (godRays?.enabled === true || (godRays && Object.keys(godRays).some((key) => key !== 'enabled'))) {
    if (!godRays.lightActorId) {
      const current = ctx.world?.postProcessing?.effects?.godRays?.lightActorId;
      const directional = (catalog.lights || []).find((light) => light.type === 'directional');
      const anyLight = (catalog.lights || [])[0];
      const chosen = current || directional?.id || anyLight?.id || null;
      if (chosen) godRays.lightActorId = chosen;
      else value.unsupported.push('God rays need an existing light actor');
    }
  }

  value.unsupported = [...new Set(value.unsupported)];
  const hasPatch = Boolean(value.play || value.ambient || value.scene || value.renderer || value.post);
  if (!hasPatch && !value.unsupported.length) {
    return { ok: false, error: 'World patch was empty after validation' };
  }
  return { ok: true, value };
}

export function formatWorldAiStatus({ changed, unsupported = [], refine = false } = {}) {
  const skipped = unsupported.filter(Boolean);
  const skipText = skipped.length ? ` Unsupported: ${skipped.join('; ')}.` : '';
  if (!changed) {
    return skipped.length
      ? `No World Settings changed.${skipText}`
      : 'No World Settings changed.';
  }
  const applied = refine ? 'Refined and applied (Ctrl+Z to undo).' : 'Applied (Ctrl+Z to undo).';
  return `${applied}${skipText}`;
}
