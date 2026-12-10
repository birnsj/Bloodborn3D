/**
 * Tripo CLI argv builders (no spawn). Kept separate so the UI/tests can import without Node spawn.
 */
import { getTripoMode } from '../../providers/tripo/tripoModes.js';
import {
  sanitizeTripoFormForModel,
  tripoModelCapabilities,
  tripoModelId,
} from '../../providers/tripo/tripoModels.js';
import {
  tripoCharacterImagePrep,
  tripoCharacterNegativePrompt,
  tripoCharacterPrompt,
} from '../../providers/tripo/tripoFormSchema.js';

function pushParam(args, key, value) {
  if (value == null || value === '') return;
  if (value === true || value === false) {
    args.push('-p', `${key}=${value ? 'true' : 'false'}`);
    return;
  }
  args.push('-p', `${key}=${value}`);
}

export function appendGenerationParams(args, form = {}, modelId = 'P2') {
  const caps = tripoModelCapabilities(modelId);
  const cleaned = sanitizeTripoFormForModel(form, modelId);
  const textured = cleaned.texture !== 'none';
  if (!textured) {
    pushParam(args, 'texture', false);
    pushParam(args, 'pbr', false);
  } else if (cleaned.pbr !== false) {
    pushParam(args, 'pbr', true);
  } else {
    pushParam(args, 'texture', true);
    pushParam(args, 'pbr', false);
  }
  if (caps.quad && cleaned.topology === 'quad') pushParam(args, 'quad', true);
  if (cleaned.face_limit !== '' && cleaned.face_limit != null) {
    pushParam(args, 'face_limit', Number(cleaned.face_limit));
  }
  if (caps.geometry_quality && cleaned.geometry_quality && cleaned.geometry_quality !== 'standard') {
    pushParam(args, 'geometry_quality', cleaned.geometry_quality);
  }
  if (cleaned.texture_quality && cleaned.texture_quality !== 'standard' && textured) {
    pushParam(args, 'texture_quality', cleaned.texture_quality);
  }
  if (textured && cleaned.texture_prompt) {
    const text = String(cleaned.texture_prompt).trim();
    if (text) {
      // Same object shape as texture-mode; steers materials on generate when supported.
      pushParam(args, 'texture_prompt', JSON.stringify({ text }));
    }
  }
  if (cleaned.auto_size) pushParam(args, 'auto_size', true);
  if (caps.smart_low_poly && cleaned.smart_low_poly) pushParam(args, 'smart_low_poly', true);
  if (cleaned.delight) pushParam(args, 'delight', true);
  if (caps.generate_parts && cleaned.generate_parts) {
    pushParam(args, 'generate_parts', true);
    pushParam(args, 'texture', false);
    pushParam(args, 'pbr', false);
  }
  if (caps.compress_geometry && cleaned.compress_geometry) {
    pushParam(args, 'compress', 'geometry');
  }
  const negative = tripoCharacterNegativePrompt(cleaned);
  if (negative) pushParam(args, 'negative_prompt', negative);
  if (cleaned.model_seed !== '' && cleaned.model_seed != null) {
    pushParam(args, 'model_seed', Number(cleaned.model_seed));
  }
  if (cleaned.texture_seed !== '' && cleaned.texture_seed != null) {
    pushParam(args, 'texture_seed', Number(cleaned.texture_seed));
  }
  if (cleaned.export_orientation) pushParam(args, 'export_orientation', cleaned.export_orientation);
}

export function buildTripoArgv({ mode, model, prompt = '', form = {}, inputPath = '' } = {}) {
  const spec = getTripoMode(mode);
  const modelId = tripoModelId(model);
  const cleaned = sanitizeTripoFormForModel(form, modelId);
  let group = 'generate';
  let sub = spec.id;
  if (spec.group === 'processing') {
    group = ['texture', 'convert'].includes(spec.id) ? 'model' : 'mesh';
    sub = spec.id === 'smart-uv' ? 'uv' : (spec.id === 'smart-segment' ? 'smartsegment' : spec.id);
  } else if (spec.group === 'animation') {
    group = 'anim';
    sub = spec.id === 'rig-check' ? 'check' : spec.id;
  }

  const args = [group, sub, '--json', '--yes', '--no-open'];

  if (spec.group === 'generation') {
    args.push('--model', modelId);
    if (spec.result === 'mesh') appendGenerationParams(args, cleaned, modelId);
  } else if (spec.id === 'texture') {
    if (cleaned.pbr !== false) args.push('-p', 'pbr=true');
    if (cleaned.texture_quality && cleaned.texture_quality !== 'standard') {
      args.push('-p', `texture_quality=${cleaned.texture_quality}`);
    }
    if (cleaned.delight) args.push('-p', 'delight=true');
    if (cleaned.texture_prompt) {
      const text = String(cleaned.texture_prompt).trim();
      // API expects an object; a bare string is ignored or rejected.
      args.push('-p', `texture_prompt=${JSON.stringify({ text })}`);
    }
  } else if (spec.id === 'convert') {
    // Tripo convert rejects GLB — use GLTF (often downloads as .glb/.gltf).
    let format = cleaned.topology === 'quad'
      ? 'FBX'
      : (cleaned.format || 'GLTF');
    if (String(format).toUpperCase() === 'GLB') format = 'GLTF';
    args.push('--format', format);
    if (cleaned.topology === 'quad') args.push('--quad');
    if (cleaned.face_limit !== '' && cleaned.face_limit != null) {
      args.push('--face-limit', String(Number(cleaned.face_limit)));
    }
    if (cleaned.force_symmetry && cleaned.topology === 'quad') {
      args.push('-p', 'force_symmetry=true');
    }
    if (cleaned.flatten_bottom) args.push('--flatten-bottom');
    if (cleaned.texture_size !== '' && cleaned.texture_size != null) {
      args.push('--texture-size', String(Number(cleaned.texture_size)));
    }
    if (format === 'FBX' && cleaned.fbx_preset) {
      args.push('--fbx-preset', cleaned.fbx_preset);
    }
    if (cleaned.export_orientation) args.push('--export-orientation', cleaned.export_orientation);
    if (cleaned.scale_factor !== '' && cleaned.scale_factor != null) {
      args.push('--scale-factor', String(Number(cleaned.scale_factor)));
    }
    if (cleaned.pivot_to_center_bottom) args.push('--pivot-to-center-bottom');
  } else if (spec.id === 'decimate') {
    if (cleaned.face_limit !== '' && cleaned.face_limit != null) {
      args.push('--face-limit', String(Number(cleaned.face_limit)));
    }
    if (cleaned.topology === 'quad') args.push('--quad');
    if (cleaned.smart_uv) args.push('--smart-uv');
    if (cleaned.bake_textures === false) args.push('--no-bake');
  } else if (spec.id === 'rig') {
    args.push('--model', cleaned.rig_model || 'v3.0');
    if (cleaned.rig_type) args.push('--rig-type', cleaned.rig_type);
    if (cleaned.rig_type === 'biped' && cleaned.rig_spec) args.push('--spec', cleaned.rig_spec);
    if (cleaned.out_format) args.push('--out-format', cleaned.out_format);
  } else if (spec.id === 'retarget') {
    const anims = String(cleaned.retarget_animations || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (anims.length) args.push('--animation', ...anims);
    if (cleaned.out_format) args.push('--out-format', cleaned.out_format);
    if (cleaned.animate_in_place) args.push('--animate-in-place');
  }

  if (inputPath) args.push(inputPath);
  if (spec.needsPrompt && prompt) {
    const spoken = spec.id === 'text-to-model' || spec.id === 'text-to-image'
      ? tripoCharacterPrompt(prompt, cleaned)
      : String(prompt).trim();
    if (spoken) args.push(spoken);
  }
  return args;
}

/** Image edit that applies T-pose, A-pose, or empty hands before image-to-model. */
export function buildTripoImagePrepArgv({ inputPath = '', form = {} } = {}) {
  const prep = tripoCharacterImagePrep(form);
  if (!prep || !inputPath) return null;
  const args = ['generate', 'image-to-image', '--json', '--yes', '--no-open', inputPath];
  if (prep.prompt) args.push('--prompt', prep.prompt);
  if (prep.template) args.push('-p', `template=${prep.template}`);
  return args;
}

/**
 * FBX (quad) → triangulated glTF for Import / preview.
 * Tripo convert allows GLTF, not GLB (CLI error: unsupported format "GLB").
 */
export function buildTripoFbxToGlbArgv({ inputPath = '' } = {}) {
  if (!inputPath) return null;
  return [
    'model', 'convert', '--json', '--yes', '--no-open',
    '--format', 'GLTF',
    inputPath,
  ];
}

export function buildTripoMakeDryRunArgv({ model, prompt = '', form = {}, inputPath = '' } = {}) {
  const modelId = tripoModelId(model);
  const cleaned = sanitizeTripoFormForModel(form, modelId);
  const args = ['make', '--json', '--yes', '--no-open', '--dry-run', '--model', modelId];
  appendGenerationParams(args, cleaned, modelId);
  if (inputPath) args.push(inputPath);
  else {
    const spoken = tripoCharacterPrompt(prompt, cleaned);
    if (spoken) args.push(spoken);
  }
  return args;
}
