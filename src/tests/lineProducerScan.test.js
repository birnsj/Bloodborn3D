import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  defaultLineProducerRootLocked,
  isEligibleLineProducerAsset,
  lineProducerRootLocked,
  scanLineProducerRegistry,
} from '../assets/lineProducerScan.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function asset(partial) {
  return {
    tags: [],
    meta: {},
    originalName: '',
    ...partial,
  };
}

const PROJECT_TEXTURE = asset({
  id: 'tex_crate',
  kind: 'texture',
  name: 'Crate',
  folder: 'Project Content/Textures',
  path: 'Project Content/Textures/tex_crate.png',
  originalName: 'crate.png',
});

describe('Line Producer scan', () => {
  it('includes Project Content textures, meshes, materials, prefabs, audio, video and particles', () => {
    const registry = {
      assets: [
        PROJECT_TEXTURE,
        asset({ id: 'mesh_a', kind: 'mesh', name: 'Box', folder: 'Project Content/Meshes', path: 'Project Content/Meshes/mesh_a.glb' }),
        asset({ id: 'mat_a', kind: 'material', name: 'Brick', folder: 'Project Content/Materials', path: 'Project Content/Materials/mat_a.json' }),
        asset({ id: 'pf_a', kind: 'prefab', name: 'Door', folder: 'Project Content/Prefabs', path: 'Project Content/Prefabs/pf_a.json' }),
        asset({ id: 'aud_a', kind: 'audio', name: 'Hit', folder: 'Project Content/Sounds', path: 'Project Content/Sounds/aud_a.wav' }),
        asset({ id: 'vid_a', kind: 'video', name: 'Clip', folder: 'Project Content/Videos', path: 'Project Content/Videos/vid_a.mp4' }),
        asset({ id: 'fx_a', kind: 'particle', name: 'Smoke', folder: 'Project Content/Particles', path: 'Project Content/Particles/fx_a.json' }),
      ],
    };
    const { rows } = scanLineProducerRegistry(registry);
    expect(rows.map((row) => row.id).sort()).toEqual([
      'aud_a', 'fx_a', 'mat_a', 'mesh_a', 'pf_a', 'tex_crate', 'vid_a',
    ]);
  });

  it('includes Engine Content when the kind is otherwise eligible and records the content root', () => {
    const engineTexture = asset({
      id: 'tex_engine',
      kind: 'texture',
      name: 'Verify',
      folder: 'Engine Content/Textures',
      path: 'Engine Content/Textures/tex_engine.png',
    });
    expect(isEligibleLineProducerAsset(engineTexture)).toBe(true);
    const { rows } = scanLineProducerRegistry({ assets: [PROJECT_TEXTURE, engineTexture] });
    expect(rows.map((row) => row.id).sort()).toEqual(['tex_crate', 'tex_engine']);
    expect(rows.find((row) => row.id === 'tex_crate').contentRoot).toBe('Project Content');
    expect(rows.find((row) => row.id === 'tex_engine').contentRoot).toBe('Engine Content');
    expect(defaultLineProducerRootLocked(rows.find((row) => row.id === 'tex_crate'))).toBe(false);
    expect(defaultLineProducerRootLocked(rows.find((row) => row.id === 'tex_engine'))).toBe(true);
    expect(lineProducerRootLocked(null, rows.find((row) => row.id === 'tex_crate'))).toBe(false);
    expect(lineProducerRootLocked({ rootLocked: true }, rows.find((row) => row.id === 'tex_crate'))).toBe(true);
  });

  it('does not treat a Project Content texture as engine from kind alone', () => {
    expect(isEligibleLineProducerAsset(PROJECT_TEXTURE)).toBe(true);
  });

  it('excludes levels, canvases, timelines, skyboxes, lensflares, controllers, characters and animations', () => {
    const excluded = [
      asset({ id: 'lvl', kind: 'level', name: 'Room', folder: 'Project Content/Levels', path: 'Project Content/Levels/room.json' }),
      asset({ id: 'cv', kind: 'canvas', name: 'Board', folder: 'Project Content/Canvases', path: 'Project Content/Canvases/cv.json' }),
      asset({ id: 'tl', kind: 'timeline', name: 'Cut', folder: 'Project Content/Timelines', path: 'Project Content/Timelines/tl.json' }),
      asset({ id: 'sky', kind: 'skybox', name: 'Sky', folder: 'Project Content/Skyboxes', path: 'Project Content/Skyboxes/sky.json' }),
      asset({ id: 'fl', kind: 'lensflare', name: 'Flare', folder: 'Project Content/Lensflares', path: 'Project Content/Lensflares/fl.json' }),
      asset({ id: 'ctrl', kind: 'controller', name: 'FPS', folder: 'Project Content/Controllers', path: 'Project Content/Controllers/ctrl.json' }),
      asset({ id: 'ch', kind: 'character', name: 'Hero', folder: 'Project Content/Characters', path: 'Project Content/Characters/ch.json' }),
      asset({ id: 'an', kind: 'animation', name: 'Walk', folder: 'Project Content/Animations', path: 'Project Content/Animations/an.json' }),
    ];
    expect(scanLineProducerRegistry({ assets: [PROJECT_TEXTURE, ...excluded] }).rows).toHaveLength(1);
  });

  it('excludes built-in, hidden, sidecar and leftover bare-root assets', () => {
    const extras = [
      asset({
        id: 'tex_builtin',
        kind: 'texture',
        name: 'Builtin',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_builtin.png',
        meta: { builtin: true },
      }),
      asset({
        id: 'tex_preview',
        kind: 'texture',
        name: 'Preview',
        folder: 'previews',
        path: 'previews/tex_crate_mesh.png',
      }),
      asset({
        id: 'mesh_orig',
        kind: 'mesh',
        name: 'Original',
        folder: 'Project Content/Meshes/originals',
        path: 'Project Content/Meshes/originals/mesh_orig.glb',
      }),
      asset({
        id: 'tex_bare',
        kind: 'texture',
        name: 'Bare',
        folder: 'Textures',
        path: 'textures/tex_bare.png',
      }),
      asset({
        id: 'tex_hidden',
        kind: 'texture',
        name: 'Hidden',
        folder: 'Project Content/Textures/.cache',
        path: 'Project Content/Textures/.cache/tex_hidden.png',
      }),
    ];
    expect(scanLineProducerRegistry({ assets: [PROJECT_TEXTURE, ...extras] }).rows.map((row) => row.id))
      .toEqual(['tex_crate']);
  });

  it('keeps row ids equal to registry asset ids', () => {
    const { rows } = scanLineProducerRegistry({ assets: [PROJECT_TEXTURE] });
    expect(rows[0].id).toBe('tex_crate');
    expect(rows[0].asset.id).toBe('tex_crate');
  });

  it('does not mutate the source registry or its entries', () => {
    const source = {
      assets: [{ ...PROJECT_TEXTURE, meta: { openArtModelId: 'm1' }, tags: ['openart'] }],
    };
    const frozen = JSON.parse(JSON.stringify(source));
    Object.freeze(source.assets[0].meta);
    Object.freeze(source.assets[0].tags);
    Object.freeze(source.assets[0]);
    Object.freeze(source.assets);
    Object.freeze(source);
    const { rows } = scanLineProducerRegistry(source);
    rows[0].name = 'Changed';
    rows[0].asset.name = 'Changed';
    rows[0].asset.meta.openArtModelId = 'other';
    expect(source).toEqual(frozen);
  });

  it('copies existing generation metadata and leaves missing fields blank', () => {
    const generated = asset({
      id: 'tex_ai',
      kind: 'texture',
      name: 'Wall',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_ai.png',
      tags: ['openart'],
      meta: { originalGenerationPrompt: 'stone wall' },
    });
    const bare = asset({
      id: 'tex_bare_meta',
      kind: 'texture',
      name: '',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_bare_meta.png',
    });
    const { rows } = scanLineProducerRegistry({ assets: [generated, bare] });
    const ai = rows.find((row) => row.id === 'tex_ai');
    const missing = rows.find((row) => row.id === 'tex_bare_meta');
    expect(ai.provider).toBe('OpenArt');
    expect(ai.prompt).toBe('stone wall');
    expect(missing.provider).toBe('');
    expect(missing.prompt).toBe('');
    expect(missing.originalName).toBe('');
    expect(missing.needsReview).toBe(true);
  });

  it('scans the shipped BloodBound registry for both Project Content and Engine Content', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
    const { rows } = scanLineProducerRegistry(registry);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((row) => row.contentRoot === 'Project Content')).toBe(true);
    expect(rows.some((row) => row.contentRoot === 'Engine Content')).toBe(true);
    expect(rows.every((row) => row.contentRoot === 'Project Content' || row.contentRoot === 'Engine Content')).toBe(true);
    expect(rows.every((row) => ['texture', 'mesh', 'material', 'prefab', 'audio', 'video', 'particle'].includes(row.kind))).toBe(true);
  });
});
