/**
 * Tripo CLI argv builders (no spawn). Kept separate so the UI/tests can import without Node spawn.
 */
import { getTripoMode } from '../../providers/tripo/tripoModes.js';
import { tripoModelId } from '../../providers/tripo/tripoModels.js';
import { tripoPoseParam } from '../../providers/tripo/tripoFormSchema.js';

function pushParam(args, key, value) {
  if (value == null || value === '') return;
  if (value === true || value === false) {
    args.push('-p', `${key}=${value ? 'true' : 'false'}`);
    return;
  }
  args.push('-p', `${key}=${value}`);
}

export function appendGenerationParams(args, form = {}) {
  const textured = form.texture !== 'none';
  if (!textured) {
    pushParam(args, 'texture', false);
    pushParam(args, 'pbr', false);
  } else if (form.pbr !== false) {
    pushParam(args, 'pbr', true);
  } else {
    pushParam(args, 'texture', true);
    pushParam(args, 'pbr', false);
  }
  if (form.topology === 'quad') pushParam(args, 'quad', true);
  if (form.face_limit !== '' && form.face_limit != null) {
    pushParam(args, 'face_limit', Number(form.face_limit));
  }
  if (form.geometry_quality && form.geometry_quality !== 'standard') {
    pushParam(args, 'geometry_quality', form.geometry_quality);
  }
  if (form.texture_quality && form.texture_quality !== 'standard' && textured) {
    pushParam(args, 'texture_quality', form.texture_quality);
  }
  if (form.auto_size) pushParam(args, 'auto_size', true);
  if (form.smart_low_poly) pushParam(args, 'smart_low_poly', true);
  if (form.delight) pushParam(args, 'delight', true);
  if (form.generate_parts) {
    pushParam(args, 'generate_parts', true);
    pushParam(args, 'texture', false);
    pushParam(args, 'pbr', false);
  }
  if (form.compress_geometry) pushParam(args, 'compress', 'geometry');
  if (form.negative_prompt) pushParam(args, 'negative_prompt', String(form.negative_prompt).trim());
  if (form.model_seed !== '' && form.model_seed != null) {
    pushParam(args, 'model_seed', Number(form.model_seed));
  }
  if (form.texture_seed !== '' && form.texture_seed != null) {
    pushParam(args, 'texture_seed', Number(form.texture_seed));
  }
  if (form.export_orientation) pushParam(args, 'export_orientation', form.export_orientation);
  const pose = tripoPoseParam(form.pose_mode, form.asset_category);
  if (pose) pushParam(args, 'pose', pose);
}

export function buildTripoArgv({ mode, model, prompt = '', form = {}, inputPath = '' } = {}) {
  const spec = getTripoMode(mode);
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
    args.push('--model', tripoModelId(model));
    if (spec.result === 'mesh') appendGenerationParams(args, form);
  } else if (spec.id === 'texture') {
    if (form.pbr !== false) args.push('-p', 'pbr=true');
    if (form.texture_quality && form.texture_quality !== 'standard') {
      args.push('-p', `texture_quality=${form.texture_quality}`);
    }
    if (form.delight) args.push('-p', 'delight=true');
    if (form.texture_prompt) {
      args.push('-p', `texture_prompt=${String(form.texture_prompt).trim()}`);
    }
  } else if (spec.id === 'convert') {
    args.push('--format', form.format || 'GLB');
    if (form.topology === 'quad') args.push('--quad');
    if (form.face_limit !== '' && form.face_limit != null) {
      args.push('--face-limit', String(Number(form.face_limit)));
    }
    if (form.force_symmetry && form.topology === 'quad') args.push('-p', 'force_symmetry=true');
    if (form.flatten_bottom) args.push('--flatten-bottom');
    if (form.texture_size !== '' && form.texture_size != null) {
      args.push('--texture-size', String(Number(form.texture_size)));
    }
    if (form.export_orientation) args.push('--export-orientation', form.export_orientation);
    if (form.scale_factor !== '' && form.scale_factor != null) {
      args.push('--scale-factor', String(Number(form.scale_factor)));
    }
    if (form.pivot_to_center_bottom) args.push('--pivot-to-center-bottom');
  } else if (spec.id === 'decimate') {
    if (form.face_limit !== '' && form.face_limit != null) {
      args.push('--face-limit', String(Number(form.face_limit)));
    }
    if (form.topology === 'quad') args.push('--quad');
    if (form.smart_uv) args.push('--smart-uv');
    if (form.bake_textures === false) args.push('--no-bake');
  } else if (spec.id === 'rig') {
    args.push('--model', form.rig_model || 'v3.0');
    if (form.rig_type) args.push('--rig-type', form.rig_type);
    if (form.rig_type === 'biped' && form.rig_spec) args.push('--spec', form.rig_spec);
    if (form.out_format) args.push('--out-format', form.out_format);
  } else if (spec.id === 'retarget') {
    const anims = String(form.retarget_animations || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (anims.length) args.push('--animation', ...anims);
    if (form.out_format) args.push('--out-format', form.out_format);
    if (form.animate_in_place) args.push('--animate-in-place');
  }

  if (inputPath) args.push(inputPath);
  if (spec.needsPrompt && prompt) args.push(String(prompt).trim());
  return args;
}

export function buildTripoMakeDryRunArgv({ model, prompt = '', form = {}, inputPath = '' } = {}) {
  const args = ['make', '--json', '--yes', '--no-open', '--dry-run', '--model', tripoModelId(model)];
  appendGenerationParams(args, form);
  if (inputPath) args.push(inputPath);
  else if (prompt) args.push(String(prompt).trim());
  return args;
}
