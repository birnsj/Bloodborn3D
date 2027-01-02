/**
 * Dependency-based game packaging: the pure planner (src/assets/gamePackagePlan.js), the build-closure
 * collector and output-directory safety (scripts/lib/gamePackage.mjs). The planner is checked on a
 * synthetic project (exact expectations) and on the real project (invariants only, so content edits do
 * not break it). Running the packaged player is `npm run package:verify`, not a unit test.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildDependencyGraph, createDependencyIndex } from '../assets/assetDependencies.js';
import { checkPackagePath, filterRegistryForPackage, planGamePackage } from '../assets/gamePackagePlan.js';
import { normalizeStartingMapRef } from '../core/gameSettings.js';
import { assertSafeOutDir, collectBuildClosure, loadProject, packagedGameSettingsJson, prepareOutDir, unreferencedPrefabFetches, writePackage } from '../../scripts/lib/gamePackage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function projectFixture(overrides = {}) {
  const registry = {
    assets: [
      { id: 'tex_a', kind: 'texture', name: 'Brick', folder: 'Project Content/Textures', path: 'Project Content/Textures/tex_a.png' },
      { id: 'tex_spare', kind: 'texture', name: 'Spare', folder: 'Project Content/Textures', path: 'Project Content/Textures/tex_spare.png' },
      { id: 'mat_a', kind: 'material', name: 'Mat', folder: 'Project Content/Materials', path: 'Project Content/Materials/mat_a.json' },
      { id: 'mesh_a', kind: 'mesh', name: 'Chair', folder: 'Project Content/Meshes', path: 'Project Content/Meshes/mesh_a.glb', meta: { previewPath: 'previews/mesh_a.png' } },
      { id: 'fx_late', kind: 'particle', name: 'Late', folder: 'Project Content/Particles', path: 'Project Content/Particles/fx_late.json' },
      { id: 'level_one', kind: 'level', name: 'one', folder: 'Project Content/Levels', path: 'Project Content/Levels/one.json', meta: { levelFile: 'one.json' } },
      { id: 'level_two', kind: 'level', name: 'two', folder: 'Project Content/Levels', path: 'Project Content/Levels/two.json', meta: { levelFile: 'two.json' } },
      { id: 'controller_firstPerson', kind: 'controller', name: 'FP', folder: 'Engine Content/Controllers', path: 'Engine Content/Controllers/controller_firstPerson.json' },
    ],
  };
  const graph = buildDependencyGraph({
    registry,
    documents: [
      { ownerId: 'mat_a', json: { id: 'mat_a', baseColorMapId: 'tex_a' } },
      { ownerId: 'level_one', json: { actors: [{ components: [{ materialId: 'mat_a' }, { assetId: 'mesh_a' }, { characterId: 'char_a' }] }] } },
      { ownerId: 'level_two', json: { actors: [{ components: [{ materialId: 'mat_gone' }] }] } },
    ],
    characters: [{ id: 'char_a', name: 'Hero', json: { id: 'char_a', meshAssetId: 'mesh_a', settings: { defaultClip: 'anim_a' } } }],
    animations: [{ id: 'anim_a', name: 'Walk', json: { id: 'anim_a', characterId: 'char_a', meshAssetId: 'mesh_a' } }],
    gameSettings: { startingMap: 'one.json' },
    ...overrides,
  });
  const files = new Map([
    ['assets/Project Content/Textures/tex_a.png', 100],
    ['assets/Project Content/Textures/tex_spare.png', 900],
    ['assets/Project Content/Materials/mat_a.json', 10],
    ['assets/Project Content/Meshes/mesh_a.glb', 500],
    ['assets/Project Content/Particles/fx_late.json', 20],
    ['assets/Project Content/Levels/one.json', 30],
    ['assets/Project Content/Levels/two.json', 30],
    ['assets/Engine Content/Controllers/controller_firstPerson.json', 5],
    ['assets/game-settings.json', 2],
    ['characters/char_a.json', 7],
    ['characters/prefabs/prefab_char_a.json', 4],
    ['animations/anim_a.json', 8],
    ['vendor/draco/gltf/draco_decoder.wasm', 300],
    ['vendor/draco/README.md', 1],
    ['vendor/basis/basis_transcoder.wasm', 200],
    ['assets/fonts/helvetiker.typeface.json', 40],
  ]);
  return {
    registry,
    index: createDependencyIndex(graph),
    fileInfo: (rel) => (files.has(rel) ? { size: files.get(rel) } : null),
    listFiles: (prefix) => [...files.keys()].filter((f) => f.startsWith(prefix)).sort(),
    files,
  };
}

const paths = (plan) => plan.files.map((f) => f.path);

describe('checkPackagePath', () => {
  it('rejects traversal, absolute paths and drive paths', () => {
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'C:\\x', 'C:/x', '\\\\server\\share', 'a\\..\\b', '']) {
      expect(checkPackagePath(bad).ok, bad).toBe(false);
    }
    expect(checkPackagePath('a\0b').ok).toBe(false);
  });

  it('rejects development folders, editor-local data, credentials and staging or temp files', () => {
    for (const bad of [
      'dev/browserSmokeAcceptance.js',
      'assets/fixtures/x.json',
      'assets/meshes/originals/a.glb',
      'assets/previews/a.png',
      '.editor-local/project-checklist.json',
      'assets/.env',
      'assets/provider-token.json',
      'assets/api_key.txt',
      'assets/Levels-staging/a.json',
      'assets/a.tmp',
      'assets/server.log',
      'characters/maps/char_a.json',
    ]) {
      expect(checkPackagePath(bad).ok, bad).toBe(false);
    }
  });

  it('normalises harmless separators and accepts ordinary content', () => {
    expect(checkPackagePath('assets\\Project Content\\.\\Meshes/a.glb')).toEqual({ ok: true, rel: 'assets/Project Content/Meshes/a.glb' });
    expect(checkPackagePath('characters/char_a.json').ok).toBe(true);
    expect(checkPackagePath('characters/prefabs/prefab_char_a.json').ok).toBe(true);
  });
});

describe('planGamePackage on a synthetic project', () => {
  it('ships exactly the hard-reference closure of the entry level, plus runtime files', () => {
    const p = projectFixture();
    const plan = planGamePackage({ ...p, entryLevels: ['one'] });
    expect(plan.errors).toEqual([]);
    expect(plan.ok).toBe(true);
    // Code-unit order (uppercase before lowercase). The character pulls in its default clip.
    expect(paths(plan)).toEqual([
      'animations/anim_a.json',
      'assets/Engine Content/Controllers/controller_firstPerson.json',
      'assets/Project Content/Levels/one.json',
      'assets/Project Content/Materials/mat_a.json',
      'assets/Project Content/Meshes/mesh_a.glb',
      'assets/Project Content/Textures/tex_a.png',
      'assets/fonts/helvetiker.typeface.json',
      'assets/game-settings.json',
      'characters/char_a.json',
      'characters/prefabs/prefab_char_a.json',
      'vendor/basis/basis_transcoder.wasm',
      'vendor/draco/gltf/draco_decoder.wasm',
    ]);
    // Unreferenced content, editor previews, documentation and the other level stay out.
    expect(paths(plan)).not.toContain('assets/Project Content/Textures/tex_spare.png');
    expect(paths(plan)).not.toContain('assets/Project Content/Particles/fx_late.json');
    expect(paths(plan).some((f) => f.includes('previews') || f.endsWith('README.md'))).toBe(false);
    expect(plan.registryIds).toEqual(['controller_firstPerson', 'level_one', 'mat_a', 'mesh_a', 'tex_a']);
  });

  it('gives every file a reason, and explains transitive files by the chain that reached them', () => {
    const p = projectFixture();
    const plan = planGamePackage({ ...p, entryLevels: ['one'] });
    for (const f of plan.files) expect(f.reason, f.path).toBeTruthy();
    const tex = plan.files.find((f) => f.path.endsWith('tex_a.png'));
    expect(tex.reason).toMatch(/referenced by .*mat_a/);
    expect(tex.chain[0]).toBe('level_one');
    expect(tex.chain.at(-1)).toBe('tex_a');
  });

  it('is deterministic regardless of the order includes are given', () => {
    const p = projectFixture();
    const a = planGamePackage({ ...p, entryLevels: ['one'], includes: ['fx_late', 'tex_spare'] });
    const b = planGamePackage({ ...p, entryLevels: ['one'], includes: ['tex_spare', 'fx_late'] });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('explicit includes and folder includes add content that nothing references', () => {
    const p = projectFixture();
    const plan = planGamePackage({ ...p, entryLevels: ['one'], includes: ['fx_late'], includeFolders: ['Project Content/Textures'] });
    expect(paths(plan)).toContain('assets/Project Content/Particles/fx_late.json');
    expect(paths(plan)).toContain('assets/Project Content/Textures/tex_spare.png');
    expect(plan.files.find((f) => f.path.endsWith('fx_late.json')).reason).toMatch(/explicit include/);
  });

  it('defaults to the Game Settings Starting Map and does not require that map when --entry is explicit', () => {
    const p = projectFixture();
    const d = planGamePackage({ ...p, startingMap: 'one.json' });
    expect(d.roots.some((r) => r.id === 'level_one')).toBe(true);
    const w = planGamePackage({ ...p, entryLevels: ['two'], startingMap: 'one.json', allowMissing: true });
    expect(w.roots.some((r) => r.id === 'level_two')).toBe(true);
    expect(w.warnings.join(' ')).not.toMatch(/Starting Map "one.json" is not packaged/);
  });

  it('retargets packaged Starting Map for an explicit entry and leaves default packaging unchanged', () => {
    const source = `${JSON.stringify({ schemaVersion: 1, startingMap: 'test-room.json', defaultQuality: 'high' }, null, 2)}\n`;
    expect(packagedGameSettingsJson(source, null)).toBe(source);
    expect(JSON.parse(packagedGameSettingsJson(source, 'combat-test-room.json'))).toEqual({
      schemaVersion: 1,
      startingMap: 'combat-test-room.json',
      defaultQuality: 'high',
    });
  });

  it('reports unresolved references as errors instead of dropping them', () => {
    const p = projectFixture();
    const plan = planGamePackage({ ...p, entryLevels: ['two'] });
    expect(plan.ok).toBe(false);
    expect(plan.missing.map((m) => m.to)).toContain('mat_gone');
    expect(plan.errors.join('\n')).toMatch(/Missing reference: .*mat_gone/);
  });

  it('errors on a missing entry, an unknown include, a missing file and an empty folder include', () => {
    const p = projectFixture();
    expect(planGamePackage({ ...p, entryLevels: ['nope'] }).errors.join('\n')).toMatch(/Entry level "nope" was not found/);
    expect(planGamePackage({ ...p, entryLevels: ['one'], includes: ['../../etc/passwd'] }).errors.join('\n')).toMatch(/not a known asset id or level/);
    expect(planGamePackage({ ...p, entryLevels: ['one'], includeFolders: ['Nowhere'] }).errors.join('\n')).toMatch(/matches no registry assets/);
    const noFile = { ...p, fileInfo: (rel) => (rel.endsWith('mesh_a.glb') ? null : p.fileInfo(rel)) };
    expect(planGamePackage({ ...noFile, entryLevels: ['one'] }).errors.join('\n')).toMatch(/file is missing on disk: public\/assets\/Project Content\/Meshes\/mesh_a\.glb/);
    expect(planGamePackage({ ...p, entryLevels: [], startingMap: null }).errors.join('\n')).toMatch(/No entry level/);
  });

  it('refuses a registry path that escapes the content root or points at editor-only content', () => {
    const p = projectFixture();
    for (const bad of ['../../secrets/key.pem', 'previews/mesh_a.png', 'C:/Windows/x.glb']) {
      const reg = { assets: p.registry.assets.map((a) => (a.id === 'mesh_a' ? { ...a, path: bad } : a)) };
      const plan = planGamePackage({ ...p, registry: reg, entryLevels: ['one'] });
      expect(plan.ok, bad).toBe(false);
      expect(plan.errors.join('\n'), bad).toMatch(/cannot ship|missing on disk/);
      expect(paths(plan), bad).not.toContain(bad);
    }
  });

  it('filters the registry to the shipped assets without touching the source registry', () => {
    const p = projectFixture();
    const before = JSON.stringify(p.registry);
    const plan = planGamePackage({ ...p, entryLevels: ['one'] });
    const filtered = filterRegistryForPackage(p.registry, plan.registryIds);
    expect(filtered.assets.map((a) => a.id)).toEqual(plan.registryIds.slice().sort((a, b) => p.registry.assets.findIndex((x) => x.id === a) - p.registry.assets.findIndex((x) => x.id === b)));
    expect(JSON.stringify(p.registry)).toBe(before);
  });
});

describe('collectBuildClosure', () => {
  const sources = {
    'player-a.js': 'import "./shared-b.js"; const l = () => import("./rapier-c.js");',
    'shared-b.js': 'import "./style-d.css";',
    'rapier-c.js': 'fetch(new URL("rapier-e.wasm", import.meta.url))',
    'style-d.css': '',
    'rapier-e.wasm': '',
    'main-editor.js': 'import "./shared-b.js"',
    'only-editor-f.js': '',
  };
  const names = new Set(Object.keys(sources));
  const html = '<script type="module" src="/assets/player-a.js"></script><link rel="stylesheet" href="/assets/style-d.css">';

  it('follows static and dynamic imports and wasm, and leaves unreachable chunks out', () => {
    const files = collectBuildClosure({ entryHtmlText: html, readText: (n) => sources[n], assetNames: names });
    expect(files).toEqual(['assets/player-a.js', 'assets/rapier-c.js', 'assets/rapier-e.wasm', 'assets/shared-b.js', 'assets/style-d.css']);
    expect(files).not.toContain('assets/main-editor.js');
    expect(files).not.toContain('assets/only-editor-f.js');
  });
});

describe('output directory safety', () => {
  it('refuses source, build, system and drive-root targets but accepts a dedicated folder anywhere safe', () => {
    const driveRoot = path.parse(ROOT).root;
    for (const bad of ['.', 'src', 'public', 'public/x', 'dist', 'docs', 'scripts', 'node_modules', driveRoot]) {
      expect(() => assertSafeOutDir(ROOT, bad), bad).toThrow();
    }
    expect(assertSafeOutDir(ROOT, 'dist-game')).toBe(path.join(ROOT, 'dist-game'));
    const outside = path.join(os.tmpdir(), 'bb-package-elsewhere');
    expect(assertSafeOutDir(ROOT, outside)).toBe(path.resolve(outside));
    if (process.platform === 'win32') {
      expect(assertSafeOutDir(ROOT, 'D:/elsewhere-package')).toBe(path.resolve('D:/elsewhere-package'));
    }
  });

  it('only cleans a directory that is empty or was produced by the packager', () => {
    const tmp = fs.mkdtempSync(path.join(ROOT, 'node_modules', '.pkgtest-'));
    try {
      fs.writeFileSync(path.join(tmp, 'precious.txt'), 'keep');
      expect(() => prepareOutDir(tmp)).toThrow(/refusing to clean/);
      expect(fs.existsSync(path.join(tmp, 'precious.txt'))).toBe(true);
      fs.rmSync(path.join(tmp, 'precious.txt'));
      fs.writeFileSync(path.join(tmp, 'package-manifest.json'), '{}');
      fs.writeFileSync(path.join(tmp, 'stale.bin'), 'x');
      prepareOutDir(tmp);
      expect(fs.readdirSync(tmp)).toEqual([]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('writes the retargeted Starting Map only into the package', () => {
    const tmp = fs.mkdtempSync(path.join(ROOT, 'node_modules', '.pkgtest-'));
    const publicDir = path.join(tmp, 'public');
    const dist = path.join(tmp, 'dist');
    const out = path.join(tmp, 'out');
    try {
      fs.mkdirSync(path.join(publicDir, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(publicDir, 'assets', 'game-settings.json'), `${JSON.stringify({ schemaVersion: 1, startingMap: 'test-room.json', defaultQuality: null }, null, 2)}\n`);
      fs.writeFileSync(path.join(dist, 'player.html'), '<html></html>');
      fs.writeFileSync(path.join(dist, 'assets', 'player.js'), 'export {};');
      const projectSettings = fs.readFileSync(path.join(publicDir, 'assets', 'game-settings.json'), 'utf8');
      writePackage({
        prepared: {
          plan: { files: [{ path: 'assets/game-settings.json', kind: 'settings', reason: 'runtime config', assetIds: [] }], registryIds: [], roots: [], counts: {}, warnings: [] },
          project: { registryRaw: { assets: [] } },
          buildFiles: ['assets/player.js'],
          dist,
          publicDir,
          packagedStartingMap: 'combat-test-room.json',
        },
        out,
      });
      expect(JSON.parse(fs.readFileSync(path.join(out, 'assets', 'game-settings.json'), 'utf8')).startingMap).toBe('combat-test-room.json');
      expect(fs.readFileSync(path.join(publicDir, 'assets', 'game-settings.json'), 'utf8')).toBe(projectSettings);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('keeps the previous package when a later write fails', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pkg-keep-'));
    const publicDir = path.join(tmp, 'public');
    const dist = path.join(tmp, 'dist');
    const out = path.join(tmp, 'out');
    try {
      fs.mkdirSync(path.join(publicDir, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(publicDir, 'assets', 'game-settings.json'), `${JSON.stringify({ schemaVersion: 1, startingMap: 'test-room.json', defaultQuality: null }, null, 2)}\n`);
      fs.writeFileSync(path.join(dist, 'player.html'), '<html>ok</html>');
      fs.writeFileSync(path.join(dist, 'assets', 'player.js'), 'export {};');
      const prepared = {
        plan: { files: [{ path: 'assets/game-settings.json', kind: 'settings', reason: 'runtime config', assetIds: [] }], registryIds: [], roots: [], counts: {}, warnings: [] },
        project: { registryRaw: { assets: [] } },
        buildFiles: ['assets/player.js'],
        dist,
        publicDir,
        assetsDir: path.join(publicDir, 'assets'),
        packagedStartingMap: null,
      };
      writePackage({ prepared, out });
      fs.writeFileSync(path.join(out, 'kept.txt'), 'previous');
      // A previous package may contain extra files; rewrite the manifest so the folder still counts as ours.
      fs.writeFileSync(path.join(out, 'package-manifest.json'), `${JSON.stringify({ schemaVersion: 1, files: [] })}\n`);
      const broken = {
        ...prepared,
        plan: { ...prepared.plan, files: [{ path: 'assets/missing.json', kind: 'settings', reason: 'runtime config', assetIds: [] }] },
      };
      expect(() => writePackage({ prepared: broken, out })).toThrow();
      expect(fs.readFileSync(path.join(out, 'player.html'), 'utf8')).toBe('<html>ok</html>');
      expect(fs.existsSync(path.join(out, 'kept.txt'))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('planGamePackage on the real project', () => {
  it('plans the Starting Map with no errors, only existing files, no editor-only content and a smaller footprint', async () => {
    const project = await loadProject({ root: ROOT });
    const publicDir = project.publicDir;
    const fileInfo = (rel) => {
      try { const st = fs.statSync(path.join(publicDir, rel)); return st.isFile() ? { size: st.size } : null; } catch { return null; }
    };
    const plan = planGamePackage({ index: project.index, registry: project.registry, fileInfo, startingMap: project.settings.startingMap });
    expect(plan.errors).toEqual([]);
    expect(plan.files.length).toBeGreaterThan(5);
    const startLevel = String(project.settings.startingMap).replace(/\.json$/, '');
    expect(plan.roots.map((r) => r.name)).toContain(startLevel);
    for (const f of plan.files) {
      expect(checkPackagePath(f.path).ok, f.path).toBe(true);
      expect(fileInfo(f.path), f.path).not.toBeNull();
      expect(f.reason, f.path).toBeTruthy();
    }
    // A single level must not drag in the whole library.
    const total = project.registry.assets.length;
    expect(plan.registryIds.length).toBeLessThan(total / 2);
    expect(plan.registryIds).toEqual(expect.arrayContaining([
      'mat_hitdecal_bullet_01',
      'mat_hitdecal_bullet_02',
      'mat_hitdecal_bullet_03',
      'mat_hitdecal_bullet_04',
      'tex_hitdecal_bullet_01',
      'tex_hitdecal_bullet_02',
      'tex_hitdecal_bullet_03',
      'tex_hitdecal_bullet_04',
      'fx_hit_spark_burst',
      'fx_hit_dust_puff',
      'fx_hit_debris_chips',
      'fx_hit_blood_spray',
      'mat_enemy_flesh',
      'aud_a8b13eab5576',
    ]));
    // Nothing editor-only: previews, soft provenance links and the editor's own data stay out.
    expect(plan.files.some((f) => /previews?\//i.test(f.path))).toBe(false);
    const before = fs.readFileSync(path.join(publicDir, 'assets', 'game-settings.json'), 'utf8');
    const entryPlan = planGamePackage({ index: project.index, registry: project.registry, fileInfo, listFiles: () => [], entryLevels: ['combat-test-room'], startingMap: project.settings.startingMap });
    const entryRoot = entryPlan.roots.find((r) => r.reason === 'entry level (--entry combat-test-room)');
    expect(normalizeStartingMapRef(project.index.node(entryRoot.id)?.file || entryRoot.name)).toBe('combat-test-room.json');
    expect(fs.readFileSync(path.join(publicDir, 'assets', 'game-settings.json'), 'utf8')).toBe(before);
  });
});

describe('package verification: full-build comparison', () => {
  it('excuses unused prefabs in any folder, and nothing else', () => {
    const asset = (kind, assetPath) => ({ kind, path: assetPath });
    const full = { assets: [
      asset('prefab', 'Project Content/Prefabs/prefab_used.json'),
      asset('prefab', 'Engine Content/Modular Pieces/prefab_starter_wall_1m.json'),
      asset('material', 'Project Content/Materials/mat_a.json'),
    ] };
    const packaged = { assets: [full.assets[0]] };
    const url = (a) => `/assets/${encodeURI(a.path)}`;
    const urls = [...full.assets.map(url), '/animations/anim_a.json'];
    expect(unreferencedPrefabFetches(urls, full, packaged)).toEqual([url(full.assets[1])]);
  });
});
