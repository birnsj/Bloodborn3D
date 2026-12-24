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
Prefer leaving map ids null unless the user names a known texture asset id.
`.trim();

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
  const system = [
    'You are a BloodBound material authoring assistant.',
    MATERIAL_AI_SCHEMA_SUMMARY,
    `Known texture asset ids (optional): ${tex}`,
    chosenAsset?.id
      ? `Chosen texture: id=${chosenAsset.id} name=${chosenAsset.name || chosenAsset.id}. If the request says use this or change texture, set baseColorMapId to this id.`
      : '',
  ].filter(Boolean).join('\n\n');

  const userParts = [];
  if (refine && currentMaterial) {
    userParts.push('Refine this material JSON (keep id; change only what the prompt asks):');
    userParts.push(JSON.stringify({
      id: currentMaterial.id,
      name: currentMaterial.name,
      shadingModel: currentMaterial.shadingModel,
      baseColor: currentMaterial.baseColor,
      roughness: currentMaterial.roughness,
      metalness: currentMaterial.metalness,
      emissive: currentMaterial.emissive,
      emissiveIntensity: currentMaterial.emissiveIntensity,
      opacity: currentMaterial.opacity,
      transparent: currentMaterial.transparent,
    }));
  }
  userParts.push(String(prompt || '').trim() || 'Create a simple matte stone material.');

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
  if (opts.preserveId) cleaned.id = opts.preserveId;
  const base = createMaterialDefinition({
    ...cleaned,
    id: opts.preserveId || cleaned.id,
  });
  return normalizeMaterialDefinition({ ...base, ...cleaned, id: base.id });
}

export function parseAndValidateMaterialAi(rawText, currentMaterial = null) {
  try {
    const value = materialDefinitionFromAiResponse(rawText, {
      preserveId: currentMaterial?.id || null,
    });
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
