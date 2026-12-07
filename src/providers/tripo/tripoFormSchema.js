/**
 * Full Tripo form catalog: generation / convert / decimate / texture / rig / retarget.
 * Field `when` is a mode id or group; UI filters with tripoFieldsForMode.
 */
import { getTripoMode } from './tripoModes.js';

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
  Object.freeze({ id: 'quad', label: 'Quad (forces FBX)' }),
]);

export const TRIPO_CONVERT_FORMATS = Object.freeze([
  Object.freeze({ id: 'GLB', label: 'GLB' }),
  Object.freeze({ id: 'GLTF', label: 'GLTF' }),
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
  Object.freeze({ id: 'tripo', label: 'Tripo' }),
  Object.freeze({ id: 'mixamo', label: 'Mixamo' }),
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

export const TRIPO_OBJECT_PRESET = Object.freeze({
  asset_category: 'prop',
  pose_mode: '',
  include_objects: false,
  texture: 'standard',
  pbr: true,
  topology: 'triangle',
  geometry_quality: 'standard',
  texture_quality: 'standard',
  auto_size: false,
  smart_low_poly: false,
  delight: false,
  generate_parts: false,
  compress_geometry: false,
  face_limit: '',
});

export const TRIPO_CHARACTER_PRESET = Object.freeze({
  ...TRIPO_OBJECT_PRESET,
  asset_category: 'character',
  pose_mode: 'tpose',
  include_objects: true,
});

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

export function defaultTripoFormValues() {
  return {
    ...TRIPO_OBJECT_PRESET,
    format: 'GLB',
    face_limit: '',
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
    rig_spec: 'tripo',
    rig_model: 'v3.0',
    out_format: 'glb',
    retarget_animations: 'preset:idle,preset:walk',
    animate_in_place: false,
    texture_prompt: '',
  };
}

function asSelectOptions(list) {
  return list.map((item) => ({
    value: item.value != null ? item.value : item.id,
    label: item.label,
  }));
}

/** Field defs for the settings form. type: select | checkbox | number | text */
export function tripoFieldsForMode(modeId) {
  const mode = getTripoMode(modeId);
  const fields = [];

  if (mode.group === 'generation' && mode.result === 'mesh') {
    fields.push(
      { id: 'texture', label: 'Generate textures', type: 'select', options: [
        { value: 'standard', label: 'On' }, { value: 'none', label: 'Off (geometry only)' },
      ] },
      { id: 'pbr', label: 'PBR maps', type: 'checkbox', note: 'Forces textures on.' },
      { id: 'topology', label: 'Topology', type: 'select', options: asSelectOptions(TRIPO_TOPOLOGY),
        note: 'Quad forces FBX output (not GLB). Import Model expects GLB — use Convert after if needed.' },
      { id: 'face_limit', label: 'Face limit', type: 'number', min: 500, max: 2000000, placeholder: 'Adaptive if empty' },
      { id: 'geometry_quality', label: 'Geometry quality', type: 'select', options: asSelectOptions(TRIPO_GEOMETRY_QUALITY) },
      { id: 'texture_quality', label: 'Texture quality', type: 'select', options: asSelectOptions(TRIPO_TEXTURE_QUALITY) },
      { id: 'auto_size', label: 'Auto size (meters)', type: 'checkbox' },
      { id: 'smart_low_poly', label: 'Smart low poly', type: 'checkbox',
        note: 'Best on simple shapes; H-series feature.' },
      { id: 'delight', label: 'Remove lighting (delight)', type: 'checkbox' },
      { id: 'generate_parts', label: 'Generate parts', type: 'checkbox',
        note: 'Requires textures/PBR off; incompatible with quad / smart low poly.' },
      { id: 'compress_geometry', label: 'Compress geometry (meshopt)', type: 'checkbox' },
      { id: 'negative_prompt', label: 'Negative prompt', type: 'text' },
      { id: 'model_seed', label: 'Model seed', type: 'number', min: 0, placeholder: 'Random' },
      { id: 'texture_seed', label: 'Texture seed', type: 'number', min: 0, placeholder: 'Random' },
      { id: 'export_orientation', label: 'Export orientation', type: 'select', options: asSelectOptions(TRIPO_ORIENTATIONS),
        note: 'Leave default if you will rig / convert later.' },
    );
  }

  if (mode.id === 'texture') {
    fields.push(
      { id: 'pbr', label: 'PBR maps', type: 'checkbox' },
      { id: 'texture_quality', label: 'Texture quality', type: 'select', options: asSelectOptions(TRIPO_TEXTURE_QUALITY) },
      { id: 'delight', label: 'Remove lighting (delight)', type: 'checkbox' },
      { id: 'texture_prompt', label: 'Texture prompt', type: 'text' },
    );
  }

  if (mode.id === 'convert') {
    fields.push(
      { id: 'format', label: 'Format', type: 'select', options: asSelectOptions(TRIPO_CONVERT_FORMATS) },
      { id: 'topology', label: 'Topology', type: 'select', options: asSelectOptions(TRIPO_TOPOLOGY),
        note: 'Quad forces FBX.' },
      { id: 'face_limit', label: 'Face limit', type: 'number', min: 500, max: 2000000, placeholder: 'Keep original' },
      { id: 'force_symmetry', label: 'Force symmetry (quad only)', type: 'checkbox' },
      { id: 'flatten_bottom', label: 'Flatten bottom', type: 'checkbox' },
      { id: 'texture_size', label: 'Texture size (px)', type: 'number', min: 256, max: 8192, placeholder: 'Default' },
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
        note: 'Spec applies to biped; actorcore/unity/unreal/vrm need rig v3.0.' },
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
