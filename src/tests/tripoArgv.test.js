import { describe, expect, it } from 'vitest';
import { buildTripoArgv, buildTripoMakeDryRunArgv } from '../dev/tripo/tripoArgv.js';
import { tripoFieldsForMode } from '../providers/tripo/tripoFormSchema.js';

describe('Tripo argv builders', () => {
  it('builds text-to-3D argv with PBR and pose', () => {
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'stone crate',
      form: { texture: 'standard', asset_category: 'character', pose_mode: 't-pose' },
    })).toEqual([
      'generate', 'text-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true', '-p', 'pose=tpose', 'stone crate',
    ]);
  });

  it('passes quad, face_limit, quality, and seeds', () => {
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
        model_seed: 7,
        texture_seed: 9,
        negative_prompt: 'blurry',
      },
      inputPath: 'C:/ref.png',
    })).toEqual([
      'generate', 'image-to-model', '--json', '--yes', '--no-open', '--model', 'P1',
      '-p', 'pbr=true',
      '-p', 'quad=true',
      '-p', 'face_limit=20000',
      '-p', 'geometry_quality=detailed',
      '-p', 'texture_quality=detailed',
      '-p', 'auto_size=true',
      '-p', 'negative_prompt=blurry',
      '-p', 'model_seed=7',
      '-p', 'texture_seed=9',
      'C:/ref.png',
    ]);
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

  it('builds make --dry-run with generation params', () => {
    expect(buildTripoMakeDryRunArgv({
      model: 'P2',
      prompt: 'crate',
      form: { texture: 'none', smart_low_poly: true },
    })).toEqual([
      'make', '--json', '--yes', '--no-open', '--dry-run', '--model', 'P2',
      '-p', 'texture=false', '-p', 'pbr=false', '-p', 'smart_low_poly=true',
      'crate',
    ]);
  });

  it('exposes full field catalogs for mesh generation, convert, and rig', () => {
    const genIds = tripoFieldsForMode('text-to-model').map((f) => f.id);
    expect(genIds).toEqual(expect.arrayContaining([
      'texture', 'pbr', 'topology', 'face_limit', 'geometry_quality', 'texture_quality',
      'auto_size', 'smart_low_poly', 'delight', 'generate_parts', 'compress_geometry',
      'negative_prompt', 'model_seed', 'texture_seed', 'export_orientation',
    ]));
    expect(tripoFieldsForMode('convert').map((f) => f.id)).toEqual(expect.arrayContaining([
      'format', 'topology', 'face_limit', 'force_symmetry', 'flatten_bottom',
    ]));
    expect(tripoFieldsForMode('rig').map((f) => f.id)).toEqual([
      'rig_type', 'rig_spec', 'rig_model', 'out_format',
    ]);
  });
});
