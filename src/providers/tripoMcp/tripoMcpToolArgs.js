/**
 * Pure builders: form + paths → MCP tool name + arguments (no network).
 */
import { tripoCharacterPrompt } from '../tripo/tripoFormSchema.js';
import { getTripoMcpMode } from './tripoMcpModes.js';
import { normalizeTripoMcpGenerateTextureQuality } from './tripoMcpFormSchema.js';
import { newIdLike } from './tripoMcpId.js';

/**
 * @param {object} opts
 * @param {object} opts.form
 * @param {string} [opts.idempotencyKey]
 * @param {string|null} [opts.sourceModelId]
 * @param {string|null} [opts.imageKey]
 * @param {{ front?: string, left?: string, right?: string, back?: string }} [opts.viewKeys]
 */
export function buildTripoMcpToolCall({
  form = {},
  idempotencyKey = null,
  sourceModelId = null,
  imageKey = null,
  viewKeys = null,
} = {}) {
  const mode = getTripoMcpMode(form.mode);
  const key = idempotencyKey || newIdLike('idem');
  const toolName = mode.tool;
  /** @type {Record<string, unknown>} */
  const args = { idempotency_key: key };

  if (mode.id === 'text_to_model' || mode.id === 'image_to_model' || mode.id === 'multiview_to_model') {
    args.family = form.family || 'hd';
    args.model_version = form.model_version || 'v3.1-20260211';
    args.texture = form.texture !== false;
    args.face_limit = Number(form.face_limit) || 5000;
    args.quad = Boolean(form.quad);
    if (args.texture) {
      args.texture_quality = normalizeTripoMcpGenerateTextureQuality(form.texture_quality);
      args.pbr = form.pbr !== false;
    }
    if (form.geometry_quality && form.geometry_quality !== 'standard') {
      args.geometry_quality = form.geometry_quality;
    }
    if (form.delight) args.delight = true;
    if (form.generate_parts) args.generate_parts = true;
    if (form.symmetry) args.symmetry = true;
    if (mode.id === 'text_to_model') {
      // Character Pose (T/A) is baked into the prompt — same clauses as CLI Tripo.
      args.prompt_text = tripoCharacterPrompt(form.prompt, form);
      if (form.negative_prompt) args.negative_prompt = String(form.negative_prompt).trim();
    }
    if (mode.id === 'image_to_model') {
      if (!imageKey) {
        return { ok: false, code: 'MISSING_REFERENCE', error: 'Image to 3D needs a reference image' };
      }
      args.image_key = imageKey;
    }
    if (mode.id === 'multiview_to_model') {
      const front = viewKeys?.front || imageKey;
      if (!front) {
        return { ok: false, code: 'MISSING_FRONT', error: 'Multiview to 3D needs a front view image' };
      }
      args.front = front;
      if (viewKeys?.left) args.left = viewKeys.left;
      if (viewKeys?.right) args.right = viewKeys.right;
      if (viewKeys?.back) args.back = viewKeys.back;
    }
    return { ok: true, toolName, args, mode, exportAfter: Boolean(mode.exportAfter) };
  }

  if (mode.id === 'image_to_multiview') {
    if (!imageKey) {
      return { ok: false, code: 'MISSING_REFERENCE', error: 'Image to multiview needs a reference image' };
    }
    args.image_key = imageKey;
    return { ok: true, toolName, args, mode, exportAfter: false };
  }

  if (mode.needsModel && !sourceModelId) {
    return {
      ok: false,
      code: 'MISSING_MODEL',
      error: `${mode.label} needs a Studio model from a previous succeeded generate.`,
    };
  }

  if (mode.id === 'texture') {
    args.source_model_id = sourceModelId;
    args.texture_quality = normalizeTripoMcpGenerateTextureQuality(form.texture_quality);
    args.delight = Boolean(form.delight);
    const prompt = String(form.texture_prompt || form.prompt || '').trim();
    if (prompt) args.prompt_text = prompt;
    else if (imageKey) args.image_key = imageKey;
    else {
      return {
        ok: false,
        code: 'MISSING_TEXTURE_INPUT',
        error: 'Texture model needs a texture prompt or a reference image.',
      };
    }
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'convert') {
    args.source_model_id = sourceModelId;
    args.format = String(form.export_format || 'glb').toLowerCase();
    if (form.export_orientation) args.export_orientation = form.export_orientation;
    if (form.texture_size !== '' && form.texture_size != null) {
      args.texture_size = Number(form.texture_size);
    }
    return { ok: true, toolName, args, mode, exportAfter: false, isExport: true };
  }

  if (mode.id === 'segment') {
    args.source_model_id = sourceModelId;
    args.segmentation_granularity = form.segmentation_granularity || 'medium';
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'complete') {
    args.source_model_id = sourceModelId;
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'remesh') {
    args.source_model_id = sourceModelId;
    args.face_limit = Number(form.face_limit) || 5000;
    args.quad = Boolean(form.quad);
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'smart_uv') {
    args.source_model_id = sourceModelId;
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'rig') {
    args.source_model_id = sourceModelId;
    args.topology = form.rig_topology || 'biped';
    if (form.rig_spec) args.spec = form.rig_spec;
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  if (mode.id === 'retarget') {
    args.source_model_id = sourceModelId;
    args.motion_source = form.motion_source || 'preset';
    const motionId = String(form.motion_id || '').trim();
    if (!motionId) {
      return { ok: false, code: 'MISSING_MOTION', error: 'Retarget needs a motion / preset id.' };
    }
    args.motion_id = motionId;
    return { ok: true, toolName, args, mode, exportAfter: true };
  }

  return { ok: false, code: 'UNKNOWN_MODE', error: `Unsupported Studio mode: ${form.mode}` };
}
