/**
 * Prompt pack + response parsing for NL → particle system JSON.
 * Engine-neutral / browser-safe. No network calls here.
 */
import {
  PARTICLE_SYSTEM_SCHEMA_VERSION,
  normalizeParticleSystemDefinition,
  particleSystemDraftFingerprint,
} from './ParticleSystemDefinition.js';

export const PARTICLE_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (no markdown, no code fences, no commentary) for a BloodBound particle system:
{
  "schemaVersion": ${PARTICLE_SYSTEM_SCHEMA_VERSION},
  "type": "particleSystem",
  "name": string,
  "seed": number,
  "category": string,
  "description": string,
  "tags": string[],
  "emitters": [ {
    "id": string, "name": string, "enabled": boolean,
    "maxParticles": 1..4096, "emissionRate": 0..2000, "duration": 0..600 (0=loop),
    "burstCount": 0..4096, "burstInterval": 0..60,
    "shape": "point"|"cone"|"sphere"|"box"|"disc",
    "shapeRadius": number, "shapeSize": {"x","y","z"}, "shapeEmitFromVolume": boolean,
    "direction": {"x","y","z"}, "spread": 0..180,
    "speedMin": 0..50, "speedMax": 0..50,
    "gravity": -50..50, "drag": 0..5, "turbulence": 0..50, "turbulenceFrequency": 0.01..60,
    "startRotation": number, "startRotationRandom": number,
    "angularVelocityMin": number, "angularVelocityMax": number,
    "lifetimeMin": 0.05..30, "lifetimeMax": 0.05..30,
    "blending": "additive"|"normal"|"multiply",
    "textureAssetId": string|null (prefer Engine Kenney ids like tex_particle_smoke_01),
    "flipbook": {"columns","rows","fps","startFrame","frameCount","loop"},
    "sizeMin","sizeMax",
    "sizeOverLife": [{"t":0..1,"value":number}],
    "colorOverLife": [{"t":0..1,"value":"#rrggbb"}],
    "opacityOverLife": [{"t":0..1,"value":0..1}],
    "velocityOverLife": [{"t":0..1,"value":number}],
    "simulationSpace": "local"|"world",
    "parameterLocks": string[],
    "sizeAttenuation": boolean, "depthWrite": boolean
  } ]
}
Use multiple emitters for layered looks. Prefer looping duration=0 for ambient gas/fire/smoke.
Never return executable code, functions, or Three.js class names.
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
  sampleSummaries = [],
  currentEffect = null,
  refine = false,
} = {}) {
  const texList = textureIds.length
    ? textureIds.slice(0, 120).join(', ')
    : 'tex_particle_smoke_01, tex_particle_fire_01, tex_particle_flame_01, tex_particle_spark_01';
  const samples = sampleSummaries.slice(0, 12).map((s) => (
    `- ${s.name} [${s.category}]: ${s.description || ''} tags=${(s.tags || []).join('|')}`
  )).join('\n');

  const system = [
    'You are a BloodBound particle effect authoring assistant.',
    PARTICLE_AI_SCHEMA_SUMMARY,
    `Available particle textures (use these ids): ${texList}`,
    samples ? `Example library effects:\n${samples}` : '',
  ].filter(Boolean).join('\n\n');

  const userParts = [];
  if (refine && currentEffect) {
    userParts.push('Refine the current particle effect JSON. Respect parameterLocks on each emitter (do not change locked fields).');
    userParts.push(`Current effect:\n${JSON.stringify(currentEffect)}`);
    userParts.push(`Refinement request: ${String(prompt || '').trim()}`);
  } else {
    userParts.push(`Create a complete particle effect for: ${String(prompt || '').trim()}`);
  }
  userParts.push('Respond with JSON only.');

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}

/** Extract a JSON object from a model reply (tolerates accidental fences). */
export function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  if (raw.startsWith('{')) {
    try { return JSON.parse(raw); } catch { /* fall through */ }
  }
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try { return JSON.parse(fence[1].trim()); } catch { /* fall through */ }
  }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch { /* fall through */ }
  }
  return null;
}

/**
 * Validate AI payload into a normalized particle definition.
 * Rejects executable-looking payloads.
 */
export function particleDefinitionFromAiResponse(text, { preserveId = null, locksFrom = null } = {}) {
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
  return normalized;
}

export function particleAiFingerprint(def) {
  return particleSystemDraftFingerprint(def);
}
