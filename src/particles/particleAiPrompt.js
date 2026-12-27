/**
 * Prompt pack + response parsing for NL → particle system JSON.
 * Engine-neutral / browser-safe. No network calls here.
 * Sprite sheets are listed with their grids; after parsing, each sheet emitter's grid is taken from
 * the sheet record, not from the model's numbers.
 */
import { normalizeSpriteSheet } from '../assets/spriteSheet.js';
import { createId } from '../core/ids.js';
import { fitEffectFlipbooks } from './particleSpriteSheet.js';
import {
  PARTICLE_SYSTEM_SCHEMA_VERSION,
  normalizeParticleSystemDefinition,
} from './ParticleSystemDefinition.js';
import { chosenAssetPromptLine, extractJsonObject } from '../core/aiPromptText.js';

export const PARTICLE_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (no markdown, no code fences, no commentary).
Use exactly these field names (BloodBound particle system schemaVersion ${PARTICLE_SYSTEM_SCHEMA_VERSION}):

Example (copy structure; change values for the request):
{
  "schemaVersion": ${PARTICLE_SYSTEM_SCHEMA_VERSION},
  "type": "particleSystem",
  "name": "Explosion",
  "category": "combat",
  "description": "One-shot blast then smoke",
  "tags": ["explosion","smoke"],
  "emitters": [
    {
      "id": "em_blast",
      "name": "Blast",
      "enabled": true,
      "maxParticles": 400,
      "emissionRate": 0,
      "duration": 0.35,
      "burstCount": 220,
      "burstInterval": 0,
      "shape": "sphere",
      "shapeRadius": 0.4,
      "direction": {"x":0,"y":1,"z":0},
      "spread": 180,
      "speedMin": 4, "speedMax": 12,
      "gravity": 2, "drag": 0.4, "turbulence": 1.5,
      "lifetimeMin": 0.25, "lifetimeMax": 0.7,
      "blending": "additive",
      "textureAssetId": "tex_particle_spark_01",
      "sizeMin": 0.15, "sizeMax": 0.45,
      "sizeOverLife": [{"t":0,"value":1},{"t":1,"value":0.2}],
      "colorOverLife": [{"t":0,"value":"#fff2a8"},{"t":0.4,"value":"#ff6a00"},{"t":1,"value":"#331100"}],
      "opacityOverLife": [{"t":0,"value":1},{"t":1,"value":0}],
      "simulationSpace": "world"
    },
    {
      "id": "em_smoke",
      "name": "Smoke",
      "enabled": true,
      "maxParticles": 180,
      "emissionRate": 40,
      "duration": 2.5,
      "burstCount": 0,
      "shape": "disc",
      "shapeRadius": 0.6,
      "direction": {"x":0,"y":1,"z":0},
      "spread": 35,
      "speedMin": 0.4, "speedMax": 1.4,
      "gravity": -0.2, "drag": 0.6, "turbulence": 0.8,
      "lifetimeMin": 1.5, "lifetimeMax": 3.0,
      "blending": "normal",
      "textureAssetId": "tex_particle_smoke_01",
      "sizeMin": 0.8, "sizeMax": 2.2,
      "sizeOverLife": [{"t":0,"value":0.5},{"t":1,"value":1.6}],
      "colorOverLife": [{"t":0,"value":"#666666"},{"t":1,"value":"#222222"}],
      "opacityOverLife": [{"t":0,"value":0.7},{"t":1,"value":0}],
      "simulationSpace": "world"
    }
  ]
}

Rules:
- duration 0 = loop forever; duration > 0 = one-shot that stops (good for explosions).
- Prefer texture ids from the available list (smoke/fire/spark Kenney ids).
- colorOverLife / opacityOverLife / sizeOverLife must be arrays of {"t":0..1,"value":...} (value for color is "#rrggbb").
- Never invent other field names (no rate, type:pointEmitter, startColor, etc.).
- Never return executable code, functions, or Three.js class names.
`.trim();

/**
 * @param {{
 *   prompt: string,
 *   textureIds?: string[],
 *   sampleSummaries?: { name: string, category: string, description: string, tags?: string[] }[],
 *   currentEffect?: object|null,
 *   refine?: boolean,
 * }} opts
 */
export function buildParticleAiMessages({
  prompt,
  textureIds = [],
  spriteSheets = {},
  sampleSummaries = [],
  currentEffect = null,
  refine = false,
  chosenAsset = null,
} = {}) {
  const sheetIds = Object.keys(spriteSheets || {}).filter((id) => normalizeSpriteSheet(spriteSheets[id]));
  const singleIds = textureIds.filter((id) => !sheetIds.includes(id));
  const texList = singleIds.length
    ? singleIds.slice(0, 120).join(', ')
    : 'tex_particle_smoke_01, tex_particle_fire_01, tex_particle_flame_01, tex_particle_spark_01';
  const sheetList = sheetIds.slice(0, 40).map((id) => {
    const sheet = normalizeSpriteSheet(spriteSheets[id]);
    const kind = sheet.fps === 0 ? 'separate stills' : 'animation';
    return `- ${id}: ${sheet.columns} columns × ${sheet.rows} rows, ${sheet.frameCount} frames (${kind})`;
  }).join('\n');
  const samples = sampleSummaries.slice(0, 12).map((s) => (
    `- ${s.name} [${s.category}]: ${s.description || ''} tags=${(s.tags || []).join('|')}`
  )).join('\n');

  const system = [
    'You are a BloodBound particle effect authoring assistant.',
    PARTICLE_AI_SCHEMA_SUMMARY,
    `Available particle textures (single images; use these ids, no flipbook): ${texList}`,
    sheetList
      ? [
        'Sprite-sheet textures (several frames in one image):',
        sheetList,
        'An emitter using a sprite sheet gets "flipbook": {"columns","rows","frameCount","startFrame","fps","loop"};'
          + ' the grid is filled in from the sheet. For an animation set "fps" (frames per second).'
          + ' For separate stills set "fps": 0 and "startFrame" (0-based) to choose the still.',
      ].join('\n')
      : '',
    samples ? `Example library effects:\n${samples}` : '',
    chosenAssetPromptLine(chosenAsset, 'texture', 'If the request says use this or change texture, set every emitter textureAssetId to this id.'),
  ].filter(Boolean).join('\n\n');

  const userParts = [];
  if (currentEffect) {
    userParts.push('Edit the open particle effect. "This" means that effect.');
    userParts.push('Keep the current name unless the request asks to rename it.');
    userParts.push('Keep each emitter id, texture, and flipbook unless the request asks to change or remove a texture.');
    userParts.push('Respect parameterLocks on each emitter (do not change locked fields).');
    userParts.push('Change only what the request asks.');
    if (refine) userParts.push('Refine: change only what the prompt asks.');
    userParts.push(`Current effect:\n${JSON.stringify(currentEffect)}`);
    userParts.push(`Request: ${String(prompt || '').trim()}`);
  } else {
    userParts.push(`Create a complete particle effect for: ${String(prompt || '').trim()}`);
  }
  userParts.push('Respond with JSON only.');

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}

/**
 * Validate AI payload into a normalized particle definition.
 * Rejects executable-looking payloads.
 */
export function particleDefinitionFromAiResponse(text, {
  preserveId = null,
  locksFrom = null,
  spriteSheets = null,
} = {}) {
  const parsed = extractJsonObject(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('AI response did not contain a particle JSON object');
    err.code = 'INVALID_AI_JSON';
    throw err;
  }
  const blob = JSON.stringify(parsed);
  if (/\bfunction\b|\b=>\b|\bnew\s+THREE\b|\brequire\s*\(|\bimport\s+/.test(blob)) {
    const err = new Error('AI response looked like executable code and was refused');
    err.code = 'AI_CODE_REFUSED';
    throw err;
  }

  let merged = { ...parsed };
  if (preserveId) merged.id = preserveId;
  if (locksFrom?.emitters?.length && Array.isArray(merged.emitters)) {
    const byId = new Map(locksFrom.emitters.map((e) => [e.id, e]));
    merged.emitters = merged.emitters.map((em) => {
      const prev = byId.get(em.id);
      if (!prev?.parameterLocks?.length) return em;
      const next = { ...em };
      for (const path of prev.parameterLocks) {
        if (Object.prototype.hasOwnProperty.call(prev, path)) next[path] = prev[path];
      }
      next.parameterLocks = prev.parameterLocks;
      return next;
    });
  }

  const normalized = normalizeParticleSystemDefinition(merged);
  if (!normalized.emitters.length) {
    const err = new Error('AI particle JSON had no emitters');
    err.code = 'INVALID_AI_JSON';
    throw err;
  }
  return spriteSheets ? normalizeParticleSystemDefinition(fitEffectFlipbooks(normalized, spriteSheets)) : normalized;
}

function promptText(prompt) {
  return String(prompt || '').trim().toLowerCase();
}

function promptAsksRename(prompt) {
  return /\b(rename|call it|name it|named)\b/.test(promptText(prompt));
}

function promptTouchesTexture(prompt) {
  return /\b(texture|textures|sprite|sprites|flipbook|sheet)\b/.test(promptText(prompt));
}

function restoreEmitterLocks(current, next) {
  if (!current?.parameterLocks?.length) return next;
  const locked = { ...next };
  for (const path of current.parameterLocks) {
    if (Object.prototype.hasOwnProperty.call(current, path)) locked[path] = current[path];
  }
  locked.parameterLocks = current.parameterLocks;
  return locked;
}

function promptAsksAdd(prompt) {
  return /\b(add|adds|adding|another|additional|extra|new (emitter|layer)s?)\b/.test(promptText(prompt));
}

const nameOf = (em) => String(em?.name || '').trim().toLowerCase();

/**
 * Which open emitters the prompt asks to remove. Only the words right after "remove" / "delete"
 * count, so "remove the gravity (from the smoke)" removes nothing. "emitter" or "layer" there
 * allows any omitted one; otherwise the emitter has to be named.
 */
function removalRequest(current, prompt) {
  const objects = promptText(prompt)
    .split(/\b(?:remove|removes|removing|delete|deletes|deleting)\b/)
    .slice(1)
    .map((part) => part.split(/[.;:!?]|\b(?:from|on|in|but|then|keep|make|change|set|add|increase|decrease)\b/)[0])
    .join(' | ');
  const says = (term) => {
    const escaped = term.replace(/s$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}s?\\b(?!['’])`).test(objects);
  };
  const words = current.map((em) => nameOf(em).split(/\s+/));
  const named = new Set(current.filter((em, index) => {
    if (!nameOf(em)) return false;
    const own = words[index].filter((w) => w.length > 2 && words.every((o, i) => i === index || !o.includes(w)));
    return [nameOf(em), ...own].some(says);
  }));
  return { named, any: says('emitter') || says('layer') };
}

/** How many of the reply's fields are unchanged from this emitter (the texture counts most). */
function likeness(cur, em) {
  return Object.keys(em).reduce((score, key) => {
    if (key === 'id' || key === 'name' || JSON.stringify(em[key]) !== JSON.stringify(cur[key])) return score;
    return score + (key === 'textureAssetId' ? 4 : 1);
  }, 0);
}

/**
 * Which reply emitter edits each open one: by id, then name. Renamed ones are paired by their
 * unchanged fields, then position, except when adding.
 */
function matchModelEmitters(current, model, prompt, removal) {
  const claimed = new Set();
  const matches = current.map(() => null);
  const claim = (find) => current.forEach((cur, index) => {
    if (matches[index]) return;
    const hit = find(cur, index);
    if (!hit || typeof hit !== 'object' || claimed.has(hit)) return;
    claimed.add(hit);
    matches[index] = hit;
  });
  claim((cur) => model.find((em) => em?.id && em.id === cur.id && !claimed.has(em)));
  claim((cur) => nameOf(cur) && model.find((em) => nameOf(em) === nameOf(cur) && !claimed.has(em)));
  if (!promptAsksAdd(prompt)) {
    // A shorter reply to "remove the flame" left the flame out; do not hand it another's edits.
    const shorter = model.length < current.length;
    current.flatMap((cur, index) => (
      matches[index] || (shorter && removal.named.has(cur))
        ? []
        : model.map((em, at) => ({ em, index, score: em && typeof em === 'object' ? likeness(cur, em) : 0, gap: Math.abs(at - index) }))
    ))
      .sort((a, b) => b.score - a.score || a.gap - b.gap)
      .forEach(({ em, index }) => {
        if (matches[index] || !em || typeof em !== 'object' || claimed.has(em)) return;
        claimed.add(em);
        matches[index] = em;
      });
  }
  return { matches, added: model.filter((em) => em && typeof em === 'object' && !claimed.has(em)) };
}

/**
 * Keep the open effect when the model rewrites fields the prompt did not ask to change.
 * @param {object} current
 * @param {object} parsed
 * @param {string} [prompt]
 */
export function applyParticleAiEdit(current, parsed, prompt = '') {
  const currentEmitters = Array.isArray(current?.emitters) ? current.emitters : [];
  const modelEmitters = Array.isArray(parsed?.emitters) ? parsed.emitters : [];
  const removal = removalRequest(currentEmitters, prompt);
  const { matches, added } = matchModelEmitters(currentEmitters, modelEmitters, prompt, removal);
  // Omission means removal only when asked, and only if the reply is recognisably this effect.
  const replied = matches.some(Boolean) || added.length > 0;
  const emitters = currentEmitters.flatMap((cur, index) => {
    const match = matches[index];
    if (!match) {
      const removing = replied && (removal.any || removal.named.has(cur));
      return removing && !cur.parameterLocks?.length ? [] : [restoreEmitterLocks(cur, { ...cur })];
    }
    const merged = { ...cur, ...match, id: cur.id };
    if (!promptTouchesTexture(prompt)) {
      merged.textureAssetId = cur.textureAssetId;
      if (cur.flipbook) merged.flipbook = cur.flipbook;
    }
    return restoreEmitterLocks(cur, merged);
  });
  const usedIds = new Set(currentEmitters.map((em) => em.id));
  for (const em of added) {
    const id = em.id && !usedIds.has(em.id) ? em.id : createId('em');
    usedIds.add(id);
    emitters.push({ ...em, id });
  }
  const renamed = typeof parsed?.name === 'string' ? parsed.name.trim() : '';
  return normalizeParticleSystemDefinition({
    ...current,
    id: current.id,
    name: promptAsksRename(prompt) && renamed ? renamed : current.name,
    category: typeof parsed?.category === 'string' ? parsed.category : current.category,
    description: typeof parsed?.description === 'string' ? parsed.description : current.description,
    tags: Array.isArray(parsed?.tags) ? parsed.tags : current.tags,
    emitters,
  });
}

export function parseAndValidateParticleAi(rawText, currentEffect = null, refine = false, { spriteSheets = null, prompt = '' } = {}) {
  try {
    if (currentEffect) {
      const parsed = extractJsonObject(rawText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const err = new Error('AI response did not contain a particle JSON object');
        err.code = 'INVALID_AI_JSON';
        throw err;
      }
      const blob = JSON.stringify(parsed);
      if (/\bfunction\b|\b=>\b|\bnew\s+THREE\b|\brequire\s*\(|\bimport\s+/.test(blob)) {
        const err = new Error('AI response looked like executable code and was refused');
        err.code = 'AI_CODE_REFUSED';
        throw err;
      }
      let value = applyParticleAiEdit(currentEffect, parsed, prompt);
      if (spriteSheets) value = normalizeParticleSystemDefinition(fitEffectFlipbooks(value, spriteSheets));
      if (!value.emitters.length) {
        const err = new Error('AI particle JSON had no emitters');
        err.code = 'INVALID_AI_JSON';
        throw err;
      }
      return { ok: true, value };
    }
    const value = particleDefinitionFromAiResponse(rawText, {
      preserveId: null,
      locksFrom: refine ? currentEffect : null,
      spriteSheets,
    });
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
