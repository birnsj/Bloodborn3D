/**
 * Mode-aware form fields for Tripo Studio MCP (select / checkbox / number / text).
 */
import { getTripoMcpMode } from './tripoMcpModes.js';

export const TRIPO_MCP_FAMILIES = Object.freeze([
  Object.freeze({ id: 'hd', label: 'HD' }),
  Object.freeze({ id: 'smart_mesh', label: 'Smart Mesh' }),
]);

export const TRIPO_MCP_MODEL_VERSIONS = Object.freeze([
  Object.freeze({ id: 'v3.1-20260211', label: 'HD v3.1', family: 'hd' }),
  Object.freeze({ id: 'v3.5-20260801', label: 'HD v3.5', family: 'hd' }),
  Object.freeze({ id: 'Nexus-v1.0-20260214', label: 'Smart Mesh Nexus v1', family: 'smart_mesh' }),
  Object.freeze({ id: 'Nexus-v2.0-20260801', label: 'Smart Mesh Nexus v2', family: 'smart_mesh' }),
]);

/** Generate tools (`tripo_*_to_model`) accept only these texture_quality values. */
export const TRIPO_MCP_GENERATE_TEXTURE_QUALITY = Object.freeze([
  Object.freeze({ id: 'standard', label: 'Standard' }),
  Object.freeze({ id: 'detailed', label: 'Detailed' }),
  Object.freeze({ id: 'extreme', label: 'Extreme' }),
]);

/** Legacy / texture-tool labels kept for mapping older presets into generate enums. */
export const TRIPO_MCP_TEXTURE_QUALITY = Object.freeze([
  ...TRIPO_MCP_GENERATE_TEXTURE_QUALITY,
  Object.freeze({ id: '2k', label: '2K (legacy → Standard)' }),
  Object.freeze({ id: '4k', label: '4K (legacy → Detailed)' }),
  Object.freeze({ id: '8k', label: '8K (legacy → Extreme)' }),
]);

/**
 * Map UI / legacy values onto Studio generate texture_quality enum.
 * MCP rejects `2k`/`4k`/`8k` on text/image/multiview generate.
 */
export function normalizeTripoMcpGenerateTextureQuality(value) {
  const v = String(value || 'standard').toLowerCase();
  if (v === 'standard' || v === 'detailed' || v === 'extreme') return v;
  if (v === '8k') return 'extreme';
  if (v === '4k') return 'detailed';
  if (v === '2k') return 'standard';
  return 'standard';
}

export const TRIPO_MCP_GEOMETRY_QUALITY = Object.freeze([
  Object.freeze({ id: 'standard', label: 'Standard' }),
  Object.freeze({ id: 'detailed', label: 'Detailed' }),
]);

export const TRIPO_MCP_EXPORT_FORMATS = Object.freeze([
  Object.freeze({ id: 'glb', label: 'GLB' }),
  Object.freeze({ id: 'fbx', label: 'FBX' }),
  Object.freeze({ id: 'obj', label: 'OBJ' }),
  Object.freeze({ id: 'usdz', label: 'USDZ' }),
  Object.freeze({ id: 'stl', label: 'STL' }),
  Object.freeze({ id: '3mf', label: '3MF' }),
]);

export const TRIPO_MCP_RIG_TOPOLOGIES = Object.freeze([
  Object.freeze({ id: 'biped', label: 'Biped' }),
  Object.freeze({ id: 'quadruped', label: 'Quadruped' }),
  Object.freeze({ id: 'hexapod', label: 'Hexapod' }),
  Object.freeze({ id: 'avian', label: 'Avian' }),
  Object.freeze({ id: 'serpentine', label: 'Serpentine' }),
  Object.freeze({ id: 'aquatic', label: 'Aquatic' }),
  Object.freeze({ id: 'others', label: 'Others' }),
]);

export const TRIPO_MCP_RIG_SPECS = Object.freeze([
  Object.freeze({ id: 'mixamo', label: 'Mixamo' }),
  Object.freeze({ id: 'tripo', label: 'Tripo' }),
  Object.freeze({ id: 'unity', label: 'Unity Humanoid' }),
  Object.freeze({ id: 'unreal', label: 'Unreal Mannequin' }),
]);

export const TRIPO_MCP_SEGMENT_GRANULARITY = Object.freeze([
  Object.freeze({ id: 'coarse', label: 'Coarse' }),
  Object.freeze({ id: 'medium', label: 'Medium' }),
  Object.freeze({ id: 'fine', label: 'Fine' }),
]);

function asSelectOptions(list) {
  return list.map((item) => ({
    value: item.id != null ? item.id : item.value,
    label: item.label,
  }));
}

/** Field defs for the settings form. type: select | checkbox | number | text */
export function tripoMcpFieldsForMode(modeId) {
  const mode = getTripoMcpMode(modeId);
  const fields = [];

  if (mode.group === 'generation' && mode.result === 'mesh') {
    fields.push(
      {
        id: 'family',
        label: 'Family',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_FAMILIES),
      },
      {
        id: 'model_version',
        label: 'Model version',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_MODEL_VERSIONS),
      },
      {
        id: 'texture',
        label: 'Generate textures',
        type: 'checkbox',
      },
      {
        id: 'pbr',
        label: 'PBR maps',
        type: 'checkbox',
        note: 'When textures are on.',
      },
      {
        id: 'texture_quality',
        label: 'Texture quality',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_GENERATE_TEXTURE_QUALITY),
      },
      {
        id: 'quad',
        label: 'Quad topology',
        type: 'checkbox',
      },
      {
        id: 'face_limit',
        label: 'Face limit',
        type: 'number',
        min: 500,
        max: 2000000,
        step: 500,
      },
      {
        id: 'geometry_quality',
        label: 'Geometry quality',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_GEOMETRY_QUALITY),
      },
      {
        id: 'delight',
        label: 'Remove lighting (delight)',
        type: 'checkbox',
      },
      {
        id: 'generate_parts',
        label: 'Generate parts',
        type: 'checkbox',
      },
      {
        id: 'symmetry',
        label: 'Force symmetry',
        type: 'checkbox',
      },
    );
    if (mode.id === 'text_to_model') {
      fields.push({
        id: 'negative_prompt',
        label: 'Negative prompt',
        type: 'text',
      });
    }
    fields.push({
      id: 'texture_prompt',
      label: 'Texture prompt',
      type: 'text',
      note: 'Readable-maps steer when textures are on (presets fill this).',
    });
  }

  if (mode.id === 'texture') {
    fields.push(
      {
        id: 'texture_quality',
        label: 'Texture quality',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_GENERATE_TEXTURE_QUALITY),
      },
      { id: 'delight', label: 'Remove lighting (delight)', type: 'checkbox' },
      {
        id: 'texture_prompt',
        label: 'Texture prompt',
        type: 'text',
        note: 'Or leave empty and use the Mode prompt / reference when supported.',
      },
    );
  }

  if (mode.id === 'convert') {
    fields.push(
      {
        id: 'export_format',
        label: 'Format',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_EXPORT_FORMATS),
      },
      {
        id: 'export_orientation',
        label: 'Export orientation',
        type: 'text',
        placeholder: 'Default',
      },
      {
        id: 'texture_size',
        label: 'Texture size (px)',
        type: 'number',
        min: 256,
        max: 8192,
        placeholder: 'Default',
      },
    );
  }

  if (mode.id === 'remesh') {
    fields.push(
      {
        id: 'face_limit',
        label: 'Face limit',
        type: 'number',
        min: 500,
        max: 2000000,
        step: 500,
      },
      { id: 'quad', label: 'Quad topology', type: 'checkbox' },
    );
  }

  if (mode.id === 'segment') {
    fields.push({
      id: 'segmentation_granularity',
      label: 'Granularity',
      type: 'select',
      options: asSelectOptions(TRIPO_MCP_SEGMENT_GRANULARITY),
    });
  }

  if (mode.id === 'rig') {
    fields.push(
      {
        id: 'rig_topology',
        label: 'Rig topology',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_RIG_TOPOLOGIES),
      },
      {
        id: 'rig_spec',
        label: 'Skeleton spec',
        type: 'select',
        options: asSelectOptions(TRIPO_MCP_RIG_SPECS),
        note: 'Mixamo matches Meshy Animation bone names.',
      },
    );
  }

  if (mode.id === 'retarget') {
    fields.push(
      {
        id: 'motion_source',
        label: 'Motion source',
        type: 'select',
        options: [
          { value: 'preset', label: 'Platform preset' },
          { value: 'motion', label: 'Owned motion id' },
        ],
      },
      {
        id: 'motion_id',
        label: 'Motion / preset id',
        type: 'text',
        placeholder: 'preset:idle or motion UUID',
        note: 'Use Refresh presets when source is preset (lists via MCP).',
      },
    );
  }

  return fields;
}
