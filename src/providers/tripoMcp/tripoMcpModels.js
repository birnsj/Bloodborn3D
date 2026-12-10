/**
 * Tripo Studio MCP — form schema + reference credit estimates + quality presets.
 * Modes live in tripoMcpModes.js; field catalogs in tripoMcpFormSchema.js.
 */

import { getTripoMcpMode, DEFAULT_TRIPO_MCP_MODE } from './tripoMcpModes.js';
import { normalizeTripoMcpGenerateTextureQuality } from './tripoMcpFormSchema.js';

export {
  TRIPO_MCP_SERVER_URL,
  TRIPO_MCP_MODES,
  TRIPO_MCP_MODE_GROUPS,
  TRIPO_MCP_OMITTED_MODES,
  DEFAULT_TRIPO_MCP_MODE,
  getTripoMcpMode,
  isTripoMcpGenerationMode,
} from './tripoMcpModes.js';
export {
  tripoMcpFieldsForMode,
  TRIPO_MCP_FAMILIES,
  TRIPO_MCP_MODEL_VERSIONS,
  TRIPO_MCP_RIG_SPECS,
  TRIPO_MCP_GENERATE_TEXTURE_QUALITY,
  normalizeTripoMcpGenerateTextureQuality,
} from './tripoMcpFormSchema.js';
export { buildTripoMcpToolCall } from './tripoMcpToolArgs.js';

export const TRIPO_MCP_ASSET_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'prop', label: 'Object' }),
  Object.freeze({ id: 'character', label: 'Character' }),
]);

export const READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT =
  'Sharp clean materials, readable clothing edges and face detail, flat clear colors, no muddy blending';

export const READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT =
  'Sharp clean materials, readable edges and surface detail, flat clear colors, no muddy blending';

/** Shared generate fields (mode/prompt stay on the live form). */
const MCP_PROP_BASE = Object.freeze({
  asset_category: 'prop',
  family: 'hd',
  model_version: 'v3.1-20260211',
  texture: true,
  pbr: true,
  geometry_quality: 'standard',
});

const MCP_CHARACTER_BASE = Object.freeze({
  ...MCP_PROP_BASE,
  asset_category: 'character',
});

export const TRIPO_MCP_PROP_GENERATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'high',
    label: 'High quality',
    ...MCP_PROP_BASE,
    face_limit: 10000,
    texture_quality: 'detailed',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'medium',
    label: 'Medium quality',
    ...MCP_PROP_BASE,
    face_limit: 5000,
    texture_quality: 'standard',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'low',
    label: 'Low quality',
    ...MCP_PROP_BASE,
    face_limit: 2500,
    texture_quality: 'standard',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'high-quad',
    label: 'High quality (Quad)',
    ...MCP_PROP_BASE,
    face_limit: 15000,
    texture_quality: 'detailed',
    quad: true,
    texture_prompt: READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT,
  }),
]);

export const TRIPO_MCP_CHARACTER_GENERATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'high',
    label: 'High quality',
    ...MCP_CHARACTER_BASE,
    face_limit: 15000,
    texture_quality: 'detailed',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'medium',
    label: 'Medium quality',
    ...MCP_CHARACTER_BASE,
    face_limit: 10000,
    texture_quality: 'standard',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'low',
    label: 'Low quality',
    ...MCP_CHARACTER_BASE,
    face_limit: 5000,
    texture_quality: 'standard',
    quad: false,
    texture_prompt: READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'high-quad',
    label: 'High quality (Quad)',
    ...MCP_CHARACTER_BASE,
    face_limit: 20000,
    texture_quality: 'detailed',
    quad: true,
    texture_prompt: READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT,
  }),
]);

/** Default form = Object Medium + image mode. */
export const TRIPO_MCP_DEFAULT_FORM = Object.freeze({
  mode: DEFAULT_TRIPO_MCP_MODE,
  prompt: '',
  negative_prompt: '',
  delight: false,
  generate_parts: false,
  symmetry: false,
  export_format: 'glb',
  export_orientation: '',
  texture_size: '',
  segmentation_granularity: 'medium',
  rig_topology: 'biped',
  rig_spec: 'mixamo',
  motion_source: 'preset',
  motion_id: 'preset:idle',
  pose_mode: '',
  include_objects: false,
  character_age: 'adult',
  character_height_meters: 1.75,
  ...TRIPO_MCP_PROP_GENERATION_PRESETS.find((p) => p.id === 'medium'),
});

const MCP_PRESET_MATCH_KEYS = Object.freeze([
  'asset_category',
  'family',
  'model_version',
  'face_limit',
  'texture_quality',
  'texture',
  'pbr',
  'quad',
  'texture_prompt',
]);

function matchMcpPresetId(formValues, presets, category) {
  const form = formValues || {};
  if ((form.asset_category === 'character' ? 'character' : 'prop') !== category) return '';
  for (const preset of presets) {
    const matches = MCP_PRESET_MATCH_KEYS.every((key) => {
      const a = form[key];
      const b = preset[key];
      if (key === 'texture' || key === 'pbr' || key === 'quad') {
        return Boolean(a) === Boolean(b);
      }
      if (key === 'face_limit') return Number(a) === Number(b);
      return String(a ?? '') === String(b ?? '');
    });
    if (matches) return preset.id;
  }
  return '';
}

export function getTripoMcpPropPreset(id) {
  return TRIPO_MCP_PROP_GENERATION_PRESETS.find((p) => p.id === id) || null;
}

export function getTripoMcpCharacterPreset(id) {
  return TRIPO_MCP_CHARACTER_GENERATION_PRESETS.find((p) => p.id === id) || null;
}

export function matchTripoMcpPropPresetId(formValues) {
  return matchMcpPresetId(formValues, TRIPO_MCP_PROP_GENERATION_PRESETS, 'prop');
}

export function matchTripoMcpCharacterPresetId(formValues) {
  return matchMcpPresetId(formValues, TRIPO_MCP_CHARACTER_GENERATION_PRESETS, 'character');
}

export function tripoMcpPresetForCategory(category) {
  return category === 'character'
    ? TRIPO_MCP_CHARACTER_GENERATION_PRESETS.find((p) => p.id === 'high')
    : TRIPO_MCP_PROP_GENERATION_PRESETS.find((p) => p.id === 'medium');
}

/**
 * Reference Studio credit estimate (not the live account balance).
 * Mesh generate: HD v3.1 base 15 + texture/PBR/quad. Other modes use mode.credits or null.
 */
export function estimateTripoMcpCredits(form = {}) {
  const mode = getTripoMcpMode(form.mode);
  const family = String(form.family || 'hd');
  const version = String(form.model_version || 'v3.1-20260211');

  if (mode.group === 'generation' && mode.result === 'mesh') {
    const texture = form.texture !== false;
    const textureQuality = normalizeTripoMcpGenerateTextureQuality(form.texture_quality);
    const pbr = texture && form.pbr !== false;
    const quad = Boolean(form.quad);

    let mesh = 15;
    if (family === 'smart_mesh') {
      mesh = version.includes('Nexus-v2') || version.includes('v2.0') ? 100 : 35;
    } else if (version.startsWith('v3.5')) {
      mesh = 30;
    }

    let textureCredits = 0;
    if (texture) {
      textureCredits = 10;
      if (textureQuality === 'detailed') textureCredits = 20;
      if (textureQuality === 'extreme') textureCredits = 30;
    }
    const pbrCredits = pbr ? 5 : 0;
    const quadCredits = quad && family === 'hd' ? 5 : 0;
    const credits = mesh + textureCredits + pbrCredits + quadCredits;
    // Follow-on GLB export is typically ~5 Studio credits when billed separately.
    const exportFollowOn = mode.exportAfter ? 5 : 0;

    return {
      ok: true,
      credits: credits + exportFollowOn,
      currency: 'studio_credits',
      breakdown: {
        mesh,
        texture: textureCredits,
        pbr: pbrCredits,
        quad: quadCredits,
        export: exportFollowOn,
      },
      note: exportFollowOn
        ? 'Reference Studio estimate (mesh + texture band + ~5 export). Not your live balance.'
        : 'Reference Studio credit estimate from Tripo MCP docs — not your live balance.',
      mode: mode.id,
      family,
      model_version: version,
      texture,
    };
  }

  if (mode.credits == null) {
    return {
      ok: true,
      credits: null,
      currency: 'studio_credits',
      breakdown: {},
      note: 'List price not published for this Studio mode — check Membership after the run.',
      mode: mode.id,
    };
  }

  const exportFollowOn = mode.exportAfter ? 5 : 0;
  return {
    ok: true,
    credits: mode.credits + exportFollowOn,
    currency: 'studio_credits',
    breakdown: { mode: mode.credits, export: exportFollowOn },
    note: exportFollowOn
      ? `Reference ~${mode.credits} for ${mode.label} + ~5 export. Not your live balance.`
      : `Reference ~${mode.credits} for ${mode.label}. Not your live balance.`,
    mode: mode.id,
  };
}

export function summarizeTripoMcpSettings(form = {}) {
  const mode = getTripoMcpMode(form.mode);
  const category = form.asset_category === 'character' ? 'Character' : 'Object';
  const lines = [
    `Category: ${category}`,
    `Mode: ${mode.label}`,
  ];
  if (mode.group === 'generation' && mode.result === 'mesh') {
    lines.push(
      `Family: ${form.family || 'hd'}`,
      `Model: ${form.model_version || 'v3.1-20260211'}`,
      `Texture: ${form.texture === false ? 'off' : `${normalizeTripoMcpGenerateTextureQuality(form.texture_quality)}${form.pbr === false ? '' : ' + PBR'}`}`,
      `Topology: ${form.quad ? 'quad' : 'triangle'}`,
      `Face limit: ${form.face_limit || 10000}`,
    );
    if (form.asset_category === 'character' && form.pose_mode) {
      lines.push(`Pose: ${form.pose_mode}`);
    }
  }
  if (form.texture_prompt) {
    lines.push(`Texture prompt: ${String(form.texture_prompt).slice(0, 80)}`);
  }
  if (mode.needsPrompt && form.prompt) {
    lines.push(`Prompt: ${String(form.prompt).slice(0, 120)}`);
  }
  if (mode.needsModel) {
    lines.push('Input: last succeeded Studio model');
  }
  if (mode.id === 'convert') {
    lines.push(`Format: ${form.export_format || 'glb'}`);
  }
  if (mode.id === 'rig') {
    lines.push(`Rig: ${form.rig_topology || 'biped'} / ${form.rig_spec || 'mixamo'}`);
  }
  return lines.join('\n');
}

export function validateTripoMcpForm(form = {}) {
  const mode = getTripoMcpMode(form.mode);
  if (mode.needsPrompt) {
    const prompt = String(form.prompt || '').trim();
    if (!prompt) {
      return { ok: false, code: 'MISSING_PROMPT', error: `${mode.label} needs a prompt.` };
    }
    if (prompt.length > 1024) {
      return { ok: false, code: 'PROMPT_TOO_LONG', error: 'Prompt max length is 1024 characters.' };
    }
  }

  if (mode.group === 'generation' && mode.result === 'mesh') {
    const faceLimit = Number(form.face_limit);
    if (!Number.isFinite(faceLimit) || faceLimit < 500 || faceLimit > 2000000) {
      return { ok: false, code: 'INVALID_FACE_LIMIT', error: 'face_limit must be 500–2,000,000.' };
    }
  }

  if (mode.id === 'remesh') {
    const faceLimit = Number(form.face_limit);
    if (!Number.isFinite(faceLimit) || faceLimit < 500 || faceLimit > 2000000) {
      return { ok: false, code: 'INVALID_FACE_LIMIT', error: 'face_limit must be 500–2,000,000.' };
    }
  }

  if (mode.id === 'retarget' && !String(form.motion_id || '').trim()) {
    return { ok: false, code: 'MISSING_MOTION', error: 'Retarget needs a motion / preset id.' };
  }

  const assetCategory = form.asset_category === 'character' ? 'character' : 'prop';
  const ageHeight = Number(form.character_height_meters);
  return {
    ok: true,
    form: {
      ...TRIPO_MCP_DEFAULT_FORM,
      ...form,
      mode: mode.id,
      asset_category: assetCategory,
      prompt: String(form.prompt || '').trim(),
      face_limit: form.face_limit === '' || form.face_limit == null
        ? TRIPO_MCP_DEFAULT_FORM.face_limit
        : Math.round(Number(form.face_limit)),
      texture: form.texture !== false,
      pbr: form.texture !== false && form.pbr !== false,
      quad: Boolean(form.quad),
      texture_quality: normalizeTripoMcpGenerateTextureQuality(form.texture_quality),
      texture_prompt: String(form.texture_prompt || '').trim(),
      delight: Boolean(form.delight),
      generate_parts: Boolean(form.generate_parts),
      symmetry: Boolean(form.symmetry),
      character_age: form.character_age === 'teenager' || form.character_age === 'child'
        ? form.character_age
        : 'adult',
      character_height_meters: Number.isFinite(ageHeight) && ageHeight > 0.1
        ? ageHeight
        : TRIPO_MCP_DEFAULT_FORM.character_height_meters,
      pose_mode: form.asset_category === 'character'
        && (form.pose_mode === 'tpose' || form.pose_mode === 'apose')
        ? form.pose_mode
        : '',
    },
  };
}

export function createDefaultTripoMcpFormValues() {
  return { ...TRIPO_MCP_DEFAULT_FORM };
}
