/**
 * Full Tripo form catalog: generation / convert / decimate / texture / rig / retarget.
 * Field `when` is a mode id or group; UI filters with tripoFieldsForMode.
 */
import { getTripoMode } from './tripoModes.js';
import { DEFAULT_TRIPO_MODEL, tripoModelCapabilities } from './tripoModels.js';

export const TRIPO_ASSET_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'prop', label: 'Object' }),
  Object.freeze({ id: 'character', label: 'Character' }),
]);

export const TRIPO_POSE_MODES = Object.freeze([
  Object.freeze({ id: '', label: 'Default' }),
  Object.freeze({ id: 'tpose', label: 'T-pose' }),
  Object.freeze({ id: 'apose', label: 'A-pose' }),
]);

export const TRIPO_GEOMETRY_QUALITY = Object.freeze([
  Object.freeze({ id: 'standard', label: 'Standard' }),
  Object.freeze({ id: 'detailed', label: 'Detailed (Ultra)' }),
]);

export const TRIPO_TEXTURE_QUALITY = Object.freeze([
  Object.freeze({ id: 'fast', label: 'Fast' }),
  Object.freeze({ id: 'standard', label: 'Standard' }),
  Object.freeze({ id: 'detailed', label: 'Detailed' }),
  Object.freeze({ id: 'extreme', label: 'Extreme (8K)' }),
]);

export const TRIPO_TOPOLOGY = Object.freeze([
  Object.freeze({ id: 'triangle', label: 'Triangle' }),
  Object.freeze({ id: 'quad', label: 'Quad (FBX; auto-converts a GLB for Import)' }),
]);

export const TRIPO_FBX_PRESETS = Object.freeze([
  Object.freeze({ id: '', label: 'Default' }),
  Object.freeze({ id: 'blender', label: 'Blender' }),
  Object.freeze({ id: '3dsmax', label: '3ds Max' }),
  Object.freeze({ id: 'mixamo', label: 'Mixamo' }),
]);

export const TRIPO_CONVERT_FORMATS = Object.freeze([
  // Tripo convert has no GLB target — GLTF is the web/glTF option (may download .glb).
  Object.freeze({ id: 'GLTF', label: 'GLTF / GLB' }),
  Object.freeze({ id: 'FBX', label: 'FBX' }),
  Object.freeze({ id: 'OBJ', label: 'OBJ' }),
  Object.freeze({ id: 'USDZ', label: 'USDZ' }),
  Object.freeze({ id: 'STL', label: 'STL' }),
  Object.freeze({ id: '3MF', label: '3MF' }),
]);

export const TRIPO_RIG_TYPES = Object.freeze([
  Object.freeze({ id: 'biped', label: 'Biped (humanoid)' }),
  Object.freeze({ id: 'quadruped', label: 'Quadruped' }),
  Object.freeze({ id: 'hexapod', label: 'Hexapod' }),
  Object.freeze({ id: 'octopod', label: 'Octopod' }),
  Object.freeze({ id: 'avian', label: 'Avian' }),
  Object.freeze({ id: 'serpentine', label: 'Serpentine' }),
  Object.freeze({ id: 'aquatic', label: 'Aquatic' }),
  Object.freeze({ id: 'others', label: 'Others' }),
]);

export const TRIPO_RIG_SPECS = Object.freeze([
  // Mixamo first — default matches Meshy Auto-rig bone names for Animation clips.
  Object.freeze({ id: 'mixamo', label: 'Mixamo' }),
  Object.freeze({ id: 'tripo', label: 'Tripo' }),
  Object.freeze({ id: 'actorcore', label: 'ActorCore' }),
  Object.freeze({ id: 'unity', label: 'Unity Humanoid' }),
  Object.freeze({ id: 'unreal', label: 'Unreal Mannequin' }),
  Object.freeze({ id: 'vrm', label: 'VRM 1.0' }),
]);

export const TRIPO_RIG_MODELS = Object.freeze([
  Object.freeze({ id: 'v3.0', label: 'Rig v3.0 (humanoid)' }),
  Object.freeze({ id: 'v2.5', label: 'Rig v2.5 (creatures)' }),
  Object.freeze({ id: 'v1.0', label: 'Rig v1.0' }),
]);

export const TRIPO_OUT_FORMATS = Object.freeze([
  Object.freeze({ id: 'glb', label: 'GLB' }),
  Object.freeze({ id: 'fbx', label: 'FBX' }),
]);

export const TRIPO_RETARGET_PRESETS = Object.freeze([
  'preset:idle', 'preset:walk', 'preset:run', 'preset:jump', 'preset:climb',
]);

export const TRIPO_ORIENTATIONS = Object.freeze([
  Object.freeze({ id: '', label: 'Default (+x)' }),
  Object.freeze({ id: '+x', label: '+X' }),
  Object.freeze({ id: '-x', label: '-X' }),
  Object.freeze({ id: '+y', label: '+Y' }),
  Object.freeze({ id: '-y', label: '-Y' }),
]);

/** Readable material steer (Tripo texture_prompt text). */
export const READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT =
  'Sharp clean materials, readable clothing edges and face detail, flat clear colors, no muddy blending';

export const READABLE_TRIPO_PROP_TEXTURE_PROMPT =
  'Sharp clean materials, readable edges and surface detail, flat clear colors, no muddy blending';

const TRIPO_PROP_PRESET_BASE = Object.freeze({
  asset_category: 'prop',
  pose_mode: '',
  include_objects: false,
  texture: 'standard',
  pbr: true,
  auto_size: false,
  smart_low_poly: false,
  delight: false,
  generate_parts: false,
  compress_geometry: false,
  geometry_quality: 'standard',
});

const TRIPO_CHARACTER_PRESET_BASE = Object.freeze({
  ...TRIPO_PROP_PRESET_BASE,
  asset_category: 'character',
  pose_mode: 'tpose',
  include_objects: false,
  auto_size: true,
  rig_spec: 'mixamo',
});

/**
 * Object quality recipes (Age-style Preset select). No Stylized — Tripo has no N1 pair.
 * Default / category handoff = Medium.
 */
export const TRIPO_PROP_GENERATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'high',
    label: 'High quality',
    model: 'P2',
    ...TRIPO_PROP_PRESET_BASE,
    topology: 'triangle',
    face_limit: 10000,
    texture_quality: 'detailed',
    texture_prompt: READABLE_TRIPO_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'medium',
    label: 'Medium quality',
    model: 'P2',
    ...TRIPO_PROP_PRESET_BASE,
    topology: 'triangle',
    face_limit: 5000,
    texture_quality: 'standard',
    texture_prompt: READABLE_TRIPO_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'low',
    label: 'Low quality',
    model: 'P1',
    ...TRIPO_PROP_PRESET_BASE,
    topology: 'triangle',
    face_limit: 2500,
    texture_quality: 'fast',
    texture_prompt: READABLE_TRIPO_PROP_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'high-quad',
    label: 'High quality (Quad)',
    model: 'P2',
    ...TRIPO_PROP_PRESET_BASE,
    topology: 'quad',
    face_limit: 15000,
    texture_quality: 'detailed',
    texture_prompt: READABLE_TRIPO_PROP_TEXTURE_PROMPT,
    format: 'FBX',
  }),
]);

/**
 * Character quality recipes. Default / category handoff = High.
 */
export const TRIPO_CHARACTER_GENERATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'high',
    label: 'High quality',
    model: 'P2',
    ...TRIPO_CHARACTER_PRESET_BASE,
    topology: 'triangle',
    face_limit: 15000,
    texture_quality: 'detailed',
    texture_prompt: READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'medium',
    label: 'Medium quality',
    model: 'P2',
    ...TRIPO_CHARACTER_PRESET_BASE,
    topology: 'triangle',
    face_limit: 10000,
    texture_quality: 'standard',
    texture_prompt: READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'low',
    label: 'Low quality',
    model: 'P1',
    ...TRIPO_CHARACTER_PRESET_BASE,
    topology: 'triangle',
    face_limit: 5000,
    texture_quality: 'fast',
    texture_prompt: READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT,
  }),
  Object.freeze({
    id: 'high-quad',
    label: 'High quality (Quad)',
    model: 'P2',
    ...TRIPO_CHARACTER_PRESET_BASE,
    topology: 'quad',
    face_limit: 20000,
    texture_quality: 'detailed',
    texture_prompt: READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT,
    format: 'FBX',
  }),
]);

/** @deprecated Prefer TRIPO_PROP_GENERATION_PRESETS medium — kept for imports. */
export const TRIPO_OBJECT_PRESET = TRIPO_PROP_GENERATION_PRESETS.find((p) => p.id === 'medium');

/** @deprecated Prefer TRIPO_CHARACTER_GENERATION_PRESETS high — kept for imports. */
export const TRIPO_CHARACTER_PRESET = TRIPO_CHARACTER_GENERATION_PRESETS.find((p) => p.id === 'high');

const TRIPO_PRESET_MATCH_KEYS = Object.freeze([
  'asset_category',
  'topology',
  'face_limit',
  'texture_quality',
  'texture',
  'pbr',
  'pose_mode',
  'include_objects',
  'auto_size',
  'texture_prompt',
  'geometry_quality',
]);

function matchTripoPresetId(formValues, presets, category, modelId) {
  const form = formValues || {};
  if ((form.asset_category === 'character' ? 'character' : 'prop') !== category) return '';
  for (const preset of presets) {
    if (modelId && preset.model && String(modelId) !== String(preset.model)) continue;
    const matches = TRIPO_PRESET_MATCH_KEYS.every((key) => {
      const a = form[key];
      const b = preset[key];
      if (key === 'include_objects' || key === 'pbr' || key === 'auto_size') {
        return Boolean(a) === Boolean(b);
      }
      if (key === 'face_limit') {
        return Number(a) === Number(b);
      }
      return String(a ?? '') === String(b ?? '');
    });
    if (matches) return preset.id;
  }
  return '';
}

export function getTripoPropGenerationPreset(id) {
  return TRIPO_PROP_GENERATION_PRESETS.find((p) => p.id === id) || null;
}

export function getTripoCharacterGenerationPreset(id) {
  return TRIPO_CHARACTER_GENERATION_PRESETS.find((p) => p.id === id) || null;
}

export function matchTripoPropGenerationPresetId(formValues, modelId) {
  return matchTripoPresetId(formValues, TRIPO_PROP_GENERATION_PRESETS, 'prop', modelId);
}

export function matchTripoCharacterGenerationPresetId(formValues, modelId) {
  return matchTripoPresetId(formValues, TRIPO_CHARACTER_GENERATION_PRESETS, 'character', modelId);
}

export function tripoPresetForCategory(category) {
  return category === 'character' ? TRIPO_CHARACTER_PRESET : TRIPO_OBJECT_PRESET;
}

export function tripoPoseParam(poseMode, assetCategory) {
  if (assetCategory !== 'character') return null;
  const pose = String(poseMode || '').trim().toLowerCase();
  if (pose === 'tpose' || pose === 't-pose') return 'tpose';
  if (pose === 'apose' || pose === 'a-pose') return 'apose';
  return null;
}

/** Text-to-model has no pose field. Tripo's own addon appends `t-pose:1:1:1:1:9` to the prompt. */
const POSE_CLAUSE = Object.freeze({
  tpose: 'full body, standing in a T-pose, arms straight out to the sides, t-pose:1:1:1:1:9',
  apose: 'full body, standing in a relaxed A-pose, arms angled down away from the body, a-pose:1:1:1:1:9',
});

const NO_HELD_PROMPT = 'empty hands, no weapons or held objects';
const NO_HELD_NEGATIVE = 'weapons, swords, guns, shields, held props, objects in the hands';

function characterStripsObjects(form) {
  return form?.asset_category === 'character' && form?.include_objects === false;
}

export function tripoCharacterPrompt(prompt, form) {
  const base = String(prompt || '').trim();
  if (form?.asset_category !== 'character') return base;
  const pose = tripoPoseParam(form.pose_mode, form.asset_category);
  const extra = [pose ? POSE_CLAUSE[pose] : '', characterStripsObjects(form) ? NO_HELD_PROMPT : '']
    .filter(Boolean)
    .join(', ');
  if (!extra) return base;
  const next = base ? `${base}, ${extra}` : extra;
  return next.slice(0, 1024);
}

export function tripoCharacterNegativePrompt(form) {
  const user = String(form?.negative_prompt || '').trim();
  const merged = characterStripsObjects(form)
    ? (user ? `${user}, ${NO_HELD_NEGATIVE}` : NO_HELD_NEGATIVE)
    : user;
  return merged.slice(0, 255);
}

/**
 * Image-to-model ignores pose and prompt. T-pose is Tripo's `t_pose` image template;
 * A-pose and "no held objects" are an image-to-image edit before the mesh.
 * Returns null when the reference should go straight to image-to-model.
 */
export function tripoCharacterImagePrep(form) {
  if (form?.asset_category !== 'character') return null;
  const pose = tripoPoseParam(form.pose_mode, form.asset_category);
  const strip = characterStripsObjects(form);
  if (!pose && !strip) return null;
  if (pose === 'tpose') {
    return {
      template: 't_pose',
      prompt: strip ? `${NO_HELD_PROMPT}, plain background` : '',
    };
  }
  if (pose === 'apose') {
    const poseLine = 'same character, full body, relaxed A-pose, arms angled down away from the body, facing the camera, plain background';
    return {
      template: '',
      prompt: strip ? `${poseLine}, ${NO_HELD_PROMPT}` : poseLine,
    };
  }
  return {
    template: '',
    prompt: `same character, ${NO_HELD_PROMPT}, plain background`,
  };
}

export function defaultTripoFormValues() {
  return {
    ...TRIPO_OBJECT_PRESET,
    format: 'GLTF',
    force_symmetry: false,
    flatten_bottom: false,
    texture_size: '',
    fbx_preset: '',
    export_orientation: '',
    scale_factor: '',
    pivot_to_center_bottom: false,
    smart_uv: false,
    bake_textures: true,
    negative_prompt: '',
    model_seed: '',
    texture_seed: '',
    rig_type: 'biped',
    // Preset may already set Mixamo; keep explicit for processing modes.
    rig_spec: TRIPO_OBJECT_PRESET.rig_spec || 'mixamo',
    rig_model: 'v3.0',
    out_format: 'glb',
    retarget_animations: 'preset:idle,preset:walk',
    animate_in_place: false,
  };
}

function asSelectOptions(list) {
  return list.map((item) => ({
    value: item.value != null ? item.value : item.id,
    label: item.label,
  }));
}

/** Field defs for the settings form. type: select | checkbox | number | text */
export function tripoFieldsForMode(modeId, modelId = DEFAULT_TRIPO_MODEL) {
  const mode = getTripoMode(modeId);
  const caps = tripoModelCapabilities(modelId);
  const fields = [];
  const faceMax = caps.faceLimitMaxTri;

  if (mode.group === 'generation' && mode.result === 'mesh') {
    const topologyOptions = caps.quad
      ? asSelectOptions(TRIPO_TOPOLOGY)
      : asSelectOptions(TRIPO_TOPOLOGY.filter((t) => t.id !== 'quad'));
    fields.push(
      { id: 'texture', label: 'Generate textures', type: 'select', options: [
        { value: 'standard', label: 'On' }, { value: 'none', label: 'Off (geometry only)' },
      ] },
      { id: 'pbr', label: 'PBR maps', type: 'checkbox', note: 'Forces textures on.' },
      { id: 'topology', label: 'Topology', type: 'select', options: topologyOptions,
        note: caps.quad
          ? 'Quad forces FBX (glTF cannot store quads). After generate we also convert a triangulated GLB for Import (~5 credits).'
          : 'P1 has no quad topology. Switch to P2 or H3.1 for quads.' },
      { id: 'face_limit', label: 'Face limit', type: 'number',
        min: caps.faceLimitMin, max: faceMax, placeholder: 'Adaptive if empty',
        note: `${caps.faceLimitMin}–${faceMax}${caps.quad ? ` (quad max ${caps.faceLimitMaxQuad})` : ''} on this model.` },
      { id: 'texture_quality', label: 'Texture quality', type: 'select', options: asSelectOptions(TRIPO_TEXTURE_QUALITY) },
      { id: 'texture_prompt', label: 'Texture prompt', type: 'text',
        note: 'Steers materials on generate when textures are on. Quality presets fill a readable-maps prompt.' },
      { id: 'auto_size', label: 'Auto size (meters)', type: 'checkbox' },
      { id: 'delight', label: 'Remove lighting (delight)', type: 'checkbox' },
      { id: 'negative_prompt', label: 'Negative prompt', type: 'text' },
      { id: 'model_seed', label: 'Model seed', type: 'number', min: 0, placeholder: 'Random' },
      { id: 'texture_seed', label: 'Texture seed', type: 'number', min: 0, placeholder: 'Random' },
      { id: 'export_orientation', label: 'Export orientation', type: 'select', options: asSelectOptions(TRIPO_ORIENTATIONS),
        note: 'Leave default if you will rig / convert later.' },
    );
    if (caps.geometry_quality) {
      fields.splice(5, 0, {
        id: 'geometry_quality',
        label: 'Geometry quality',
        type: 'select',
        options: asSelectOptions(TRIPO_GEOMETRY_QUALITY),
        note: 'H-series only.',
      });
    }
    if (caps.smart_low_poly) {
      fields.push({
        id: 'smart_low_poly',
        label: 'Smart low poly',
        type: 'checkbox',
        note: 'H-series only. Best on simple shapes.',
      });
    }
    if (caps.generate_parts) {
      fields.push({
        id: 'generate_parts',
        label: 'Generate parts',
        type: 'checkbox',
        note: 'H-series only. Requires textures/PBR off; do not combine with quad or smart low poly.',
      });
    }
    if (caps.compress_geometry) {
      fields.push({
        id: 'compress_geometry',
        label: 'Compress geometry (meshopt)',
        type: 'checkbox',
        note: 'H-series only.',
      });
    }
  }

  if (mode.id === 'texture') {
    fields.push(
      { id: 'pbr', label: 'PBR maps', type: 'checkbox' },
      { id: 'texture_quality', label: 'Texture quality', type: 'select', options: asSelectOptions(TRIPO_TEXTURE_QUALITY) },
      { id: 'delight', label: 'Remove lighting (delight)', type: 'checkbox' },
      { id: 'texture_prompt', label: 'Texture prompt', type: 'text',
        note: 'Sent as Tripo texture_prompt text. Prefer this for imported meshes.' },
    );
  }

  if (mode.id === 'convert') {
    fields.push(
      { id: 'format', label: 'Format', type: 'select', options: asSelectOptions(TRIPO_CONVERT_FORMATS),
        note: 'Quad forces FBX. Convert FBX → GLB for editor Import (triangles; quads cannot live in glTF).' },
      { id: 'topology', label: 'Topology', type: 'select', options: asSelectOptions(TRIPO_TOPOLOGY),
        note: 'Quad forces FBX.' },
      { id: 'face_limit', label: 'Face limit', type: 'number', min: 500, max: 2000000, placeholder: 'Keep original' },
      { id: 'force_symmetry', label: 'Force symmetry (quad only)', type: 'checkbox' },
      { id: 'flatten_bottom', label: 'Flatten bottom', type: 'checkbox' },
      { id: 'texture_size', label: 'Texture size (px)', type: 'number', min: 256, max: 8192, placeholder: 'Default' },
      { id: 'fbx_preset', label: 'FBX preset', type: 'select', options: asSelectOptions(TRIPO_FBX_PRESETS),
        note: 'Only applies when Format is FBX.' },
      { id: 'export_orientation', label: 'Export orientation', type: 'select', options: asSelectOptions(TRIPO_ORIENTATIONS) },
      { id: 'scale_factor', label: 'Scale factor', type: 'number', min: 0.001, max: 1000, step: 0.01, placeholder: '1' },
      { id: 'pivot_to_center_bottom', label: 'Pivot to center bottom', type: 'checkbox' },
    );
  }

  if (mode.id === 'decimate') {
    fields.push(
      { id: 'face_limit', label: 'Face limit', type: 'number', min: 500, max: 20000, placeholder: 'Required for target' },
      { id: 'topology', label: 'Topology', type: 'select', options: asSelectOptions(TRIPO_TOPOLOGY) },
      { id: 'smart_uv', label: 'Smart UV (same task)', type: 'checkbox' },
      { id: 'bake_textures', label: 'Bake textures', type: 'checkbox' },
    );
  }

  if (mode.id === 'rig' || mode.id === 'rig-check') {
    fields.push(
      { id: 'rig_type', label: 'Rig type', type: 'select', options: asSelectOptions(TRIPO_RIG_TYPES) },
      { id: 'rig_spec', label: 'Skeleton spec', type: 'select', options: asSelectOptions(TRIPO_RIG_SPECS),
        note: 'Mixamo matches Meshy Animation bone names. Tripo native is for Tripo-only pipelines. Spec applies to biped; actorcore/unity/unreal/vrm need rig v3.0.' },
      { id: 'rig_model', label: 'Rig model', type: 'select', options: asSelectOptions(TRIPO_RIG_MODELS) },
      { id: 'out_format', label: 'Output format', type: 'select', options: asSelectOptions(TRIPO_OUT_FORMATS) },
    );
  }

  if (mode.id === 'retarget') {
    fields.push(
      { id: 'retarget_animations', label: 'Animations (comma list)', type: 'text',
        placeholder: 'preset:idle,preset:walk',
        note: `Presets include ${TRIPO_RETARGET_PRESETS.join(', ')} (≤5, billed each).` },
      { id: 'out_format', label: 'Output format', type: 'select', options: asSelectOptions(TRIPO_OUT_FORMATS) },
      { id: 'animate_in_place', label: 'Animate in place (no root motion)', type: 'checkbox' },
    );
  }

  return fields;
}

/** @deprecated use tripoFieldsForMode — kept for older imports */
export function tripoFormFields(modeId) {
  return tripoFieldsForMode(modeId).filter((f) => f.id === 'texture' || f.id === 'format');
}
