import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildTripoArgv,
  buildTripoFbxToGlbArgv,
  buildTripoImagePrepArgv,
  buildTripoMakeDryRunArgv,
} from '../dev/tripo/tripoArgv.js';
import {
  defaultTripoFormValues,
  READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT,
  READABLE_TRIPO_PROP_TEXTURE_PROMPT,
  TRIPO_CHARACTER_GENERATION_PRESETS,
  TRIPO_CHARACTER_PRESET,
  TRIPO_PROP_GENERATION_PRESETS,
  TRIPO_RIG_SPECS,
  getTripoCharacterGenerationPreset,
  getTripoPropGenerationPreset,
  matchTripoCharacterGenerationPresetId,
  matchTripoPropGenerationPresetId,
  tripoFieldsForMode,
} from '../providers/tripo/tripoFormSchema.js';
import { sanitizeTripoFormForModel } from '../providers/tripo/tripoModels.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Tripo argv builders', () => {
  it('builds text-to-3D argv with PBR and pose', () => {
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'stone crate',
      form: { texture: 'standard', asset_category: 'character', pose_mode: 't-pose' },
    })).toEqual([
      'generate', 'text-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true',
      'stone crate, full body, standing in a T-pose, arms straight out to the sides, t-pose:1:1:1:1:9',
    ]);
  });

  it('writes A-pose and no held objects into the text prompt and negative prompt', () => {
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'knight',
      form: {
        texture: 'standard',
        asset_category: 'character',
        pose_mode: 'apose',
        include_objects: false,
        negative_prompt: 'blurry',
      },
    })).toEqual([
      'generate', 'text-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true',
      '-p', 'negative_prompt=blurry, weapons, swords, guns, shields, held props, objects in the hands',
      'knight, full body, standing in a relaxed A-pose, arms angled down away from the body, a-pose:1:1:1:1:9, empty hands, no weapons or held objects',
    ]);
  });

  it('prepares an image-to-image edit for T-pose, A-pose, and empty hands', () => {
    expect(buildTripoImagePrepArgv({
      inputPath: 'C:/ref.png',
      form: { asset_category: 'character', pose_mode: 'tpose', include_objects: true },
    })).toEqual([
      'generate', 'image-to-image', '--json', '--yes', '--no-open', 'C:/ref.png',
      '-p', 'template=t_pose',
    ]);
    expect(buildTripoImagePrepArgv({
      inputPath: 'C:/ref.png',
      form: { asset_category: 'character', pose_mode: 'apose', include_objects: false },
    })).toEqual([
      'generate', 'image-to-image', '--json', '--yes', '--no-open', 'C:/ref.png',
      '--prompt', 'same character, full body, relaxed A-pose, arms angled down away from the body, facing the camera, plain background, empty hands, no weapons or held objects',
    ]);
    expect(buildTripoImagePrepArgv({
      inputPath: 'C:/ref.png',
      form: { asset_category: 'character', pose_mode: '', include_objects: true },
    })).toBeNull();
    expect(buildTripoArgv({
      mode: 'image-to-model',
      model: 'P2',
      form: { texture: 'standard', asset_category: 'character', pose_mode: 'tpose' },
      inputPath: 'C:/ref.png',
    })).not.toContain('pose=tpose');
  });

  it('passes face_limit, texture quality, and seeds, and strips P1-unsupported flags', () => {
    expect(buildTripoArgv({
      mode: 'image-to-model',
      model: 'P1',
      form: {
        texture: 'standard',
        pbr: true,
        topology: 'quad',
        face_limit: 20000,
        geometry_quality: 'detailed',
        texture_quality: 'detailed',
        auto_size: true,
        smart_low_poly: true,
        generate_parts: true,
        compress_geometry: true,
        model_seed: 7,
        texture_seed: 9,
        negative_prompt: 'blurry',
      },
      inputPath: 'C:/ref.png',
    })).toEqual([
      'generate', 'image-to-model', '--json', '--yes', '--no-open', '--model', 'P1',
      '-p', 'pbr=true',
      '-p', 'face_limit=20000',
      '-p', 'texture_quality=detailed',
      '-p', 'auto_size=true',
      '-p', 'negative_prompt=blurry',
      '-p', 'model_seed=7',
      '-p', 'texture_seed=9',
      'C:/ref.png',
    ]);
  });

  it('keeps quad on P2 and H3.1, and converts FBX to GLB without --quad', () => {
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'crate',
      form: { texture: 'standard', topology: 'quad' },
    })).toEqual([
      'generate', 'text-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true', '-p', 'quad=true', 'crate',
    ]);
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'H3.1',
      prompt: 'crate',
      form: {
        texture: 'standard',
        topology: 'quad',
        geometry_quality: 'detailed',
        smart_low_poly: true,
      },
    })).toContain('geometry_quality=detailed');
    expect(buildTripoFbxToGlbArgv({ inputPath: 'C:/m.fbx' })).toEqual([
      'model', 'convert', '--json', '--yes', '--no-open',
      '--format', 'GLTF', 'C:/m.fbx',
    ]);
    expect(sanitizeTripoFormForModel({ topology: 'quad', smart_low_poly: true }, 'P1')).toEqual(
      expect.objectContaining({ topology: 'triangle', smart_low_poly: false }),
    );
  });

  it('builds convert / decimate / rig / retarget argv', () => {
    expect(buildTripoArgv({
      mode: 'convert',
      form: { format: 'FBX', topology: 'quad', face_limit: 10000, flatten_bottom: true },
      inputPath: 'C:/m.glb',
    })).toEqual([
      'model', 'convert', '--json', '--yes', '--no-open',
      '--format', 'FBX', '--quad', '--face-limit', '10000', '--flatten-bottom',
      'C:/m.glb',
    ]);

    expect(buildTripoArgv({
      mode: 'decimate',
      form: { face_limit: 5000, topology: 'quad', smart_uv: true, bake_textures: false },
      inputPath: 'C:/m.glb',
    })).toEqual([
      'mesh', 'decimate', '--json', '--yes', '--no-open',
      '--face-limit', '5000', '--quad', '--smart-uv', '--no-bake',
      'C:/m.glb',
    ]);

    expect(buildTripoArgv({
      mode: 'rig',
      form: { rig_model: 'v3.0', rig_type: 'biped', rig_spec: 'mixamo', out_format: 'glb' },
      inputPath: 'C:/m.glb',
    })).toEqual([
      'anim', 'rig', '--json', '--yes', '--no-open',
      '--model', 'v3.0', '--rig-type', 'biped', '--spec', 'mixamo', '--out-format', 'glb',
      'C:/m.glb',
    ]);

    expect(buildTripoArgv({
      mode: 'rig-check',
      inputPath: 'C:/m.glb',
    })).toEqual([
      'anim', 'check', '--json', '--yes', '--no-open', 'C:/m.glb',
    ]);

    expect(buildTripoArgv({
      mode: 'retarget',
      form: {
        retarget_animations: 'preset:idle, preset:walk',
        out_format: 'fbx',
        animate_in_place: true,
      },
      inputPath: 'C:/rigged.glb',
    })).toEqual([
      'anim', 'retarget', '--json', '--yes', '--no-open',
      '--animation', 'preset:idle', 'preset:walk',
      '--out-format', 'fbx', '--animate-in-place',
      'C:/rigged.glb',
    ]);
  });

  it('builds make --dry-run with generation params and strips P2-unsupported smart_low_poly', () => {
    expect(buildTripoMakeDryRunArgv({
      model: 'P2',
      prompt: 'crate',
      form: { texture: 'none', smart_low_poly: true },
    })).toEqual([
      'make', '--json', '--yes', '--no-open', '--dry-run', '--model', 'P2',
      '-p', 'texture=false', '-p', 'pbr=false',
      'crate',
    ]);
  });

  it('sends texture_prompt as JSON and wires fbx_preset on convert', () => {
    expect(buildTripoArgv({
      mode: 'texture',
      form: { pbr: true, texture_prompt: 'worn leather' },
      inputPath: 'C:/m.glb',
    })).toEqual([
      'model', 'texture', '--json', '--yes', '--no-open',
      '-p', 'pbr=true',
      '-p', 'texture_prompt={"text":"worn leather"}',
      'C:/m.glb',
    ]);
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'crate',
      form: {
        texture: 'standard',
        texture_prompt: READABLE_TRIPO_PROP_TEXTURE_PROMPT,
        face_limit: 5000,
      },
    })).toEqual(expect.arrayContaining([
      '-p', `texture_prompt=${JSON.stringify({ text: READABLE_TRIPO_PROP_TEXTURE_PROMPT })}`,
      '-p', 'face_limit=5000',
    ]));
    expect(buildTripoArgv({
      mode: 'convert',
      form: { format: 'FBX', fbx_preset: 'mixamo' },
      inputPath: 'C:/m.glb',
    })).toEqual([
      'model', 'convert', '--json', '--yes', '--no-open',
      '--format', 'FBX', '--fbx-preset', 'mixamo',
      'C:/m.glb',
    ]);
  });

  it('exposes Object/Character quality presets with readable texture prompts (no Stylized)', () => {
    expect(TRIPO_PROP_GENERATION_PRESETS.map((p) => p.id)).toEqual([
      'high', 'medium', 'low', 'high-quad',
    ]);
    expect(TRIPO_CHARACTER_GENERATION_PRESETS.map((p) => p.id)).toEqual([
      'high', 'medium', 'low', 'high-quad',
    ]);
    for (const preset of TRIPO_PROP_GENERATION_PRESETS) {
      expect(preset.texture_prompt).toBe(READABLE_TRIPO_PROP_TEXTURE_PROMPT);
    }
    for (const preset of TRIPO_CHARACTER_GENERATION_PRESETS) {
      expect(preset.texture_prompt).toBe(READABLE_TRIPO_CHARACTER_TEXTURE_PROMPT);
    }
    const defaults = defaultTripoFormValues();
    expect(matchTripoPropGenerationPresetId(defaults, 'P2')).toBe('medium');
    expect(defaults.face_limit).toBe(5000);
    expect(getTripoPropGenerationPreset('medium').model).toBe('P2');
    expect(getTripoCharacterGenerationPreset('high').face_limit).toBe(15000);
    expect(matchTripoCharacterGenerationPresetId(
      { ...TRIPO_CHARACTER_PRESET, texture_prompt: 'custom' },
      'P2',
    )).toBe('');
  });

  it('defaults Auto-rig skeleton spec to Mixamo for Meshy Animation bone names', () => {
    expect(defaultTripoFormValues().rig_spec).toBe('mixamo');
    expect(TRIPO_CHARACTER_PRESET.rig_spec).toBe('mixamo');
    expect(TRIPO_RIG_SPECS[0].id).toBe('mixamo');
    const note = tripoFieldsForMode('rig').find((f) => f.id === 'rig_spec')?.note || '';
    expect(note).toMatch(/Meshy Animation/i);
  });

  it('exposes Skeleton spec on Tripo Results next to Auto-rig', () => {
    const results = fs.readFileSync(
      path.join(SRC, 'editor/tripo/TripoResults.jsx'),
      'utf8',
    );
    const autoRig = results.indexOf('Auto-rig…');
    const spec = results.indexOf('Skeleton spec');
    expect(spec).toBeGreaterThan(-1);
    expect(autoRig).toBeGreaterThan(spec);
    expect(results).toContain("tripoSetFormValue('rig_spec'");
  });

  it('exposes model-aware field catalogs for mesh generation, convert, and rig', () => {
    const p2 = tripoFieldsForMode('text-to-model', 'P2').map((f) => f.id);
    expect(p2).toEqual(expect.arrayContaining([
      'texture', 'pbr', 'topology', 'face_limit', 'texture_quality', 'texture_prompt',
      'auto_size', 'delight', 'negative_prompt', 'model_seed', 'texture_seed', 'export_orientation',
    ]));
    expect(p2).not.toContain('geometry_quality');
    expect(p2).not.toContain('smart_low_poly');
    expect(tripoFieldsForMode('text-to-model', 'H3.1').map((f) => f.id)).toEqual(
      expect.arrayContaining(['geometry_quality', 'smart_low_poly', 'generate_parts', 'compress_geometry']),
    );
    expect(tripoFieldsForMode('convert').map((f) => f.id)).toEqual(expect.arrayContaining([
      'format', 'topology', 'face_limit', 'force_symmetry', 'flatten_bottom', 'fbx_preset',
    ]));
    expect(tripoFieldsForMode('rig').map((f) => f.id)).toEqual([
      'rig_type', 'rig_spec', 'rig_model', 'out_format',
    ]);
  });
});
