/**
 * Tripo Studio MCP modes — CLI Tripo–shaped groups, wired to official MCP tools.
 * Omits CLI-only modes with no honest MCP counterpart (see TRIPO_MCP_OMITTED_MODES).
 */

export const TRIPO_MCP_SERVER_URL = 'https://msapi.tripo3d.ai/mcp';

export const TRIPO_MCP_MODE_GROUPS = Object.freeze([
  Object.freeze({ id: 'generation', label: 'Generation' }),
  Object.freeze({ id: 'processing', label: 'Processing' }),
  Object.freeze({ id: 'animation', label: 'Animation' }),
]);

/**
 * @typedef {{
 *   id: string,
 *   label: string,
 *   group: 'generation'|'processing'|'animation',
 *   tool: string,
 *   result: 'mesh'|'image'|'export',
 *   needsPrompt?: boolean,
 *   needsImage?: boolean,
 *   needsModel?: boolean,
 *   needsMultiview?: boolean,
 *   exportAfter?: boolean,
 *   credits: number|null,
 * }} TripoMcpMode
 */

/** @type {readonly TripoMcpMode[]} */
export const TRIPO_MCP_MODES = Object.freeze([
  Object.freeze({
    id: 'text_to_model',
    label: 'Text to 3D',
    group: 'generation',
    tool: 'tripo_text_to_model',
    result: 'mesh',
    needsPrompt: true,
    exportAfter: true,
    credits: 30,
  }),
  Object.freeze({
    id: 'image_to_model',
    label: 'Image to 3D',
    group: 'generation',
    tool: 'tripo_image_to_model',
    result: 'mesh',
    needsImage: true,
    exportAfter: true,
    credits: 30,
  }),
  Object.freeze({
    id: 'multiview_to_model',
    label: 'Multiview to 3D',
    group: 'generation',
    tool: 'tripo_multiview_to_model',
    result: 'mesh',
    needsMultiview: true,
    exportAfter: true,
    credits: 30,
  }),
  Object.freeze({
    id: 'image_to_multiview',
    label: 'Image to multiview',
    group: 'generation',
    tool: 'tripo_generate_multiview_images',
    result: 'image',
    needsImage: true,
    exportAfter: false,
    credits: null,
  }),
  Object.freeze({
    id: 'texture',
    label: 'Texture model',
    group: 'processing',
    tool: 'tripo_texture_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 10,
  }),
  Object.freeze({
    id: 'convert',
    label: 'Convert / export',
    group: 'processing',
    tool: 'tripo_export_model',
    result: 'export',
    needsModel: true,
    exportAfter: false,
    credits: 5,
  }),
  Object.freeze({
    id: 'segment',
    label: 'Segment mesh',
    group: 'processing',
    tool: 'tripo_segment_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 40,
  }),
  Object.freeze({
    id: 'complete',
    label: 'Complete mesh',
    group: 'processing',
    tool: 'tripo_complete_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 50,
  }),
  Object.freeze({
    id: 'remesh',
    label: 'Retopology',
    group: 'processing',
    tool: 'tripo_remesh_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 10,
  }),
  Object.freeze({
    id: 'smart_uv',
    label: 'Smart UV',
    group: 'processing',
    tool: 'tripo_uv_unwrap',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 20,
  }),
  Object.freeze({
    id: 'rig',
    label: 'Auto rig',
    group: 'animation',
    tool: 'tripo_rig_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 25,
  }),
  Object.freeze({
    id: 'retarget',
    label: 'Retarget animation',
    group: 'animation',
    tool: 'tripo_retarget_model',
    result: 'mesh',
    needsModel: true,
    exportAfter: true,
    credits: 10,
  }),
]);

/** CLI Tripo modes with no Studio MCP tool — do not show in the Mode dropdown. */
export const TRIPO_MCP_OMITTED_MODES = Object.freeze([
  Object.freeze({ id: 'text-to-image', reason: 'No Studio MCP text-to-image tool' }),
  Object.freeze({ id: 'image-to-image', reason: 'No Studio MCP image-to-image tool' }),
  Object.freeze({ id: 'edit-multiview', reason: 'No Studio MCP edit-multiview tool' }),
  Object.freeze({ id: 'rig-check', reason: 'Free CLI Rig check has no MCP counterpart' }),
  Object.freeze({ id: 'smart-segment', reason: 'Use Segment with granularity instead' }),
]);

export const DEFAULT_TRIPO_MCP_MODE = 'image_to_model';

export function getTripoMcpMode(id) {
  return TRIPO_MCP_MODES.find((m) => m.id === id) || TRIPO_MCP_MODES.find((m) => m.id === DEFAULT_TRIPO_MCP_MODE);
}

export function isTripoMcpGenerationMode(modeId) {
  const mode = getTripoMcpMode(modeId);
  return mode?.group === 'generation' && mode.result === 'mesh';
}
