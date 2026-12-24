/**
 * Prompt pack + response parsing for NL → material definition JSON.
 * Engine-neutral. No network. Never invent Planar Reflector actors.
 */
import {
  MATERIAL_SCHEMA_VERSION,
  MATERIAL_SHADING_MODELS,
  createMaterialDefinition,
  normalizeMaterialDefinition,
} from './MaterialDefinition.js';

const ALLOWED_MAP_KEYS = [
  'baseColorMapId',
  'normalMapId',
  'roughnessMapId',
  'metalnessMapId',
  'aoMapId',
  'bumpMapId',
  'displacementMapId',
  'alphaMapId',
  'lightMapId',
  'emissiveMapId',
  'clearcoatMapId',
  'clearcoatNormalMapId',
  'clearcoatRoughnessMapId',
  'transmissionMapId',
  'thicknessMapId',
  'sheenColorMapId',
  'sheenRoughnessMapId',
  'specularIntensityMapId',
  'specularColorMapId',
  'iridescenceMapId',
  'iridescenceThicknessMapId',
  'anisotropyMapId',
  'matcapMapId',
  'gradientMapId',
];

const SHINY_ROUGHNESS = 0.12;
const REALLY_SHINY_ROUGHNESS = 0.06;

export const MATERIAL_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (no markdown, no code fences) for a BloodBound material:
{
  "schemaVersion": ${MATERIAL_SCHEMA_VERSION},
  "type": "material",
  "name": string,
  "shadingModel": ${MATERIAL_SHADING_MODELS.map((s) => `"${s}"`).join('|')},
  "baseColor": "#rrggbb",
  "roughness": 0..1, "metalness": 0..1,
  "emissive": "#rrggbb", "emissiveIntensity": number,
  "opacity": 0..1, "transparent": boolean,
  map ids as null or existing asset ids only (keys: ${ALLOWED_MAP_KEYS.join(', ')}),
  physical extras when shadingModel is "physical" (clearcoat, transmission, sheen, …)
}
Do NOT invent Planar Reflector actors, Three.js class names, executable code, or unknown map keys.
`.trim();

function materialAiSnapshot(material) {
  const snap = {
    id: material.id,
    name: material.name,
    shadingModel: material.shadingModel,
    baseColor: material.baseColor,
    roughness: material.roughness,
    metalness: material.metalness,
    emissive: material.emissive,
    emissiveIntensity: material.emissiveIntensity,
    opacity: material.opacity,
    transparent: material.transparent,
  };
  for (const key of ALLOWED_MAP_KEYS) snap[key] = material[key] ?? null;
  return snap;
}

function promptText(prompt) {
  return String(prompt || '').trim().toLowerCase();
}

export function promptAsksRename(prompt) {
  return /\b(rename|call it|name it|named)\b/.test(promptText(prompt));
}

export function promptTouchesMaps(prompt) {
  return /\b(texture|textures|map|maps)\b/.test(promptText(prompt));
}

export function promptTouchesShading(prompt) {
  return /\b(glass|physical|clearcoat|transmission|toon|matcap|unlit|basic)\b/.test(promptText(prompt));
}

export function promptAsksMetal(prompt) {
  return /\b(metal|metallic|metalness|chrome|steel|gold|silver|brass|copper|iron|alumin(?:um|ium))\b/.test(promptText(prompt));
}

export function promptAsksShinier(prompt) {
  const text = promptText(prompt);
  if (/\b(less shiny|less glossy|matte|matt|rough|rougher)\b/.test(text)) return false;
  return /\b(shiny|shinier|glossy|gloss|polished|mirror)\b/.test(text);
}

function shinyRoughnessTarget(prompt) {
  return /\b(really|very|super|extremely)\b/.test(promptText(prompt))
    ? REALLY_SHINY_ROUGHNESS
    : SHINY_ROUGHNESS;
}

/**
 * Keep the open material when the model rewrites fields the prompt did not ask to change.
 * @param {object} current
 * @param {object} fromModel
 * @param {object} cleanedKeys
 * @param {string} [prompt]
 */
export function applyMaterialAiEdit(current, fromModel, cleanedKeys, prompt = '') {
  const next = { ...current };
  for (const key of Object.keys(cleanedKeys || {})) {
    if (key === 'id' || key === 'type' || key === 'schemaVersion' || key === 'reflective') continue;
    if (fromModel[key] !== undefined) next[key] = fromModel[key];
  }
  if (!promptAsksRename(prompt)) next.name = current.name;
  if (!promptTouchesShading(prompt)) next.shadingModel = current.shadingModel;
  if (!promptTouchesMaps(prompt)) {
    for (const key of ALLOWED_MAP_KEYS) next[key] = current[key] ?? null;
  }
  if (!promptAsksMetal(prompt)) next.metalness = current.metalness;
  if (promptAsksShinier(prompt)) {
    const target = shinyRoughnessTarget(prompt);
    if (!(Number(next.roughness) <= target)) next.roughness = target;
  }
  next.id = current.id;
  return normalizeMaterialDefinition(next);
}

/**
 * @param {{
 *   prompt: string,
 *   currentMaterial?: object|null,
 *   refine?: boolean,
 *   textureIds?: string[],
 * }} opts
 */
export function buildMaterialAiMessages({
  prompt,
  currentMaterial = null,
  refine = false,
  textureIds = [],
  chosenAsset = null,
} = {}) {
  const tex = textureIds.length
    ? textureIds.slice(0, 80).join(', ')
    : '(use null for maps unless an id is known)';
  const editing = Boolean(currentMaterial);
  const system = [
    'You are a BloodBound material authoring assistant.',
    MATERIAL_AI_SCHEMA_SUMMARY,
    editing
      ? [
        'Edit the open material. "This" means that material.',
        'Keep the current name unless the request asks to rename it.',
        'Keep the current shading model unless the request asks for glass, physical, clearcoat, toon, matcap, or unlit.',
        'Keep every map id that is already set unless the request asks to change or remove a texture.',
        'Shiny, glossy, or polished means lower roughness. Keep metalness unless the request asks for metal, chrome, or a named metal.',
        'Change only what the request asks.',
        refine ? 'Refine: change only what the prompt asks.' : '',
      ].filter(Boolean).join('\n')
      : 'Prefer leaving map ids null unless the user names a known texture asset id.',
    `Known texture asset ids (optional): ${tex}`,
    chosenAsset?.id
      ? `Chosen texture: id=${chosenAsset.id} name=${chosenAsset.name || chosenAsset.id}. If the request says use this or change texture, set baseColorMapId to this id.`
      : '',
  ].filter(Boolean).join('\n\n');

  const userParts = [];
  if (editing) {
    userParts.push('Edit this material JSON. Keep id. Change only what the request asks:');
    userParts.push(JSON.stringify(materialAiSnapshot(currentMaterial)));
  }
  userParts.push(String(prompt || '').trim() || (editing
    ? 'Make this material match the request.'
    : 'Create a simple matte stone material.'));

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}

export function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1].trim() : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

function cleanMaterialAiPayload(parsed) {
  const lowered = JSON.stringify(parsed).toLowerCase();
  if (lowered.includes('three.') || /\bfunction\b/.test(lowered) || lowered.includes('eval(')) {
    const err = new Error('Rejected unsafe material payload');
    err.code = 'UNSAFE';
    throw err;
  }
  const cleaned = { ...parsed };
  for (const key of Object.keys(cleaned)) {
    if (key.endsWith('MapId') && !ALLOWED_MAP_KEYS.includes(key)) {
      delete cleaned[key];
    }
  }
  // Never invent live reflections from material AI.
  delete cleaned.reflective;
  return cleaned;
}

/**
 * @param {string} rawText
 * @param {{ preserveId?: string|null }} [opts]
 */
export function materialDefinitionFromAiResponse(rawText, opts = {}) {
  const parsed = extractJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    const err = new Error('Model did not return a JSON material object');
    err.code = 'PARSE';
    throw err;
  }
  const cleaned = cleanMaterialAiPayload(parsed);
  if (opts.preserveId) cleaned.id = opts.preserveId;
  const base = createMaterialDefinition({
    ...cleaned,
    id: opts.preserveId || cleaned.id,
  });
  return normalizeMaterialDefinition({ ...base, ...cleaned, id: base.id });
}

export function parseAndValidateMaterialAi(rawText, currentMaterial = null, opts = {}) {
  try {
    const parsed = extractJsonObject(rawText);
    if (!parsed || typeof parsed !== 'object') {
      const err = new Error('Model did not return a JSON material object');
      err.code = 'PARSE';
      throw err;
    }
    const cleaned = cleanMaterialAiPayload(parsed);
    const value = materialDefinitionFromAiResponse(rawText, {
      preserveId: currentMaterial?.id || null,
    });
    if (!currentMaterial) return { ok: true, value };
    return {
      ok: true,
      value: applyMaterialAiEdit(currentMaterial, value, cleaned, opts.prompt || ''),
    };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
