/**
 * Asset dependency graph: extraction, graph building, queries, delete impact, packaging closure,
 * and a coverage check against every shipped document so a new reference key cannot go untracked.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GAME_SETTINGS_NODE_ID,
  buildDependencyGraph,
  createDependencyIndex,
  describeDeleteImpact,
  extractAssetReferences,
  nodeReport,
  referenceKeyLabel,
  withDocumentOverride,
} from '../assets/assetDependencies.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
const ASSETS = path.join(ROOT, 'public', 'assets');

const pairs = (refs) => refs.map((r) => `${r.key}:${r.targetId}`).sort();

describe('extractAssetReferences', () => {
  it('reads level actor references across component types', () => {
    const level = {
      scene: { environmentAssetId: 'tex_env', skyboxAssetId: 'sky_a' },
      actors: [
        {
          id: 'actor_1',
          parentId: 'actor_0',
          components: [
            { type: 'Brush', materialId: 'mat_a', faceMaterials: { px: 'mat_b', py: 'mat_c' } },
            { type: 'StaticMesh', assetId: 'mesh_a', materialOverrides: { 'Cube:0': 'mat_d' }, lodLevels: [{ assetId: 'mesh_lod' }] },
            { type: 'ParticleEmitter', particleAssetId: 'fx_a' },
            { type: 'Light', lensflareAssetId: 'flare_a', lensflareElements: [{ textureAssetId: 'tex_flare' }], spotMapId: 'tex_spot' },
            { type: 'Environment', normalMap0Id: 'tex_n0', normalMap1Id: 'tex_n1', mapId: 'tex_decal' },
            { type: 'PlayerSpawn', characterId: 'char_a', playerPrefabId: 'prefab_player' },
          ],
          prefab: { prefabId: 'prefab_a' },
        },
      ],
      play: { controllerAssetId: 'controller_a' },
      postProcessing: { lut: { textureAssetId: 'tex_lut' } },
    };
    expect(pairs(extractAssetReferences(level, { ownerId: 'level_x' }))).toEqual([
      'assetId:mesh_a', 'assetId:mesh_lod', 'characterId:char_a', 'controllerAssetId:controller_a',
      'playerPrefabId:prefab_player',
      'environmentAssetId:tex_env', 'faceMaterials:mat_b', 'faceMaterials:mat_c',
      'lensflareAssetId:flare_a', 'mapId:tex_decal', 'materialId:mat_a', 'materialOverrides:mat_d',
      'normalMap0Id:tex_n0', 'normalMap1Id:tex_n1', 'particleAssetId:fx_a', 'prefabId:prefab_a',
      'skyboxAssetId:sky_a', 'spotMapId:tex_spot', 'textureAssetId:tex_flare', 'textureAssetId:tex_lut',
    ].sort());
  });

  it('never treats an actor or node parentId as an asset', () => {
    const doc = { actors: [{ id: 'a', parentId: 'mesh_a' }], pawn: { nodes: [{ id: 'n', parentId: 'root' }] } };
    expect(extractAssetReferences(doc, { ownerId: 'level_x', ownerKind: 'level' })).toEqual([]);
  });

  it('reads every material map slot, including ones added later, and the instance parent', () => {
    const instance = {
      id: 'mat_inst',
      parentId: 'mat_base',
      overrides: { normalMapId: 'tex_n', someFutureMapId: 'tex_future' },
      baseColorMapId: 'tex_c',
    };
    expect(pairs(extractAssetReferences(instance, { ownerId: 'mat_inst', ownerKind: 'material' }))).toEqual([
      'baseColorMapId:tex_c', 'normalMapId:tex_n', 'parentId:mat_base', 'someFutureMapId:tex_future',
    ]);
    expect(pairs(extractAssetReferences({
      footstepSoundId: 'aud_step',
      bodyHitSoundId: 'aud_body',
      objectHitSoundId: 'aud_obj',
      wallSoundId: 'aud_wall',
      hitDecalMaterialId: 'mat_hit',
      hitParticleAssetId: 'fx_hit',
    }, { ownerId: 'mat_snd', ownerKind: 'material' }))).toEqual([
      'bodyHitSoundId:aud_body',
      'footstepSoundId:aud_step',
      'hitDecalMaterialId:mat_hit',
      'hitParticleAssetId:fx_hit',
      'objectHitSoundId:aud_obj',
      'wallSoundId:aud_wall',
    ]);
    expect(extractAssetReferences({
      hitDecalMaterialId: 'none',
    }, { ownerId: 'mat_off', ownerKind: 'material' })).toEqual([]);
    // The same `parentId` key on a non-material document is not a reference.
    expect(extractAssetReferences({ parentId: 'x' }, { ownerKind: 'level' })).toEqual([]);
  });

  it('marks provenance keys soft and ignores empty values and self references', () => {
    const doc = {
      id: 'mat_a',
      sourceTextureId: 'tex_src',
      generatedNormalMapId: 'tex_gen',
      baseColorMapId: '',
      normalMapId: null,
      roughnessMapId: 'mat_a',
    };
    const refs = extractAssetReferences(doc, { ownerId: 'mat_a', ownerKind: 'material' });
    expect(refs.map((r) => [r.key, r.soft])).toEqual([['sourceTextureId', true], ['generatedNormalMapId', true]]);
  });

  it('reads nested prefab ids from an array', () => {
    expect(pairs(extractAssetReferences({ nestedPrefabIds: ['prefab_a', 'prefab_b'] }))).toEqual([
      'nestedPrefabIds:prefab_a', 'nestedPrefabIds:prefab_b',
    ]);
  });

  it('labels keys for people', () => {
    expect(referenceKeyLabel('materialId')).toBe('Material');
    expect(referenceKeyLabel('normalMapId')).toBe('Normal map');
    expect(referenceKeyLabel('clearcoatNormalMapId')).toBe('Clearcoat normal map');
    expect(referenceKeyLabel('normalMap0Id')).toBe('Normal map');
    expect(referenceKeyLabel('startingMap')).toBe('Starting Map');
    expect(referenceKeyLabel('cloudTextureAssetId')).toBe('Cloud texture');
  });
});

function sampleGraph() {
  const registry = {
    assets: [
      { id: 'tex_a', kind: 'texture', name: 'Brick', folder: 'Project Content/Textures' },
      { id: 'tex_unused', kind: 'texture', name: 'Spare', folder: 'Project Content/Textures' },
      { id: 'tex_eng', kind: 'texture', name: 'Engine tex', folder: 'Engine Content/Textures' },
      { id: 'mat_base', kind: 'material', name: 'Base', folder: 'Project Content/Materials' },
      { id: 'mat_inst', kind: 'material', name: 'Inst', folder: 'Project Content/Materials', meta: { parentId: 'mat_base' } },
      { id: 'mesh_a', kind: 'mesh', name: 'Chair', folder: 'Project Content/Meshes', meta: { derivedFrom: 'mesh_src' } },
      { id: 'mesh_src', kind: 'mesh', name: 'Chair source', folder: 'Project Content/Meshes' },
      { id: 'sky_a', kind: 'skybox', name: 'Sky', folder: 'Engine Content/Skyboxes', meta: { imageAssetId: 'tex_eng' } },
      { id: 'eng_mat', kind: 'material', name: 'Engine mat', folder: 'Engine Content/Materials' },
      { id: 'level_one', kind: 'level', name: 'one', folder: 'Project Content/Levels', meta: { levelFile: 'one.json' } },
      { id: 'level_two', kind: 'level', name: 'two', folder: 'Project Content/Levels', meta: { levelFile: 'two.json' } },
    ],
  };
  return buildDependencyGraph({
    registry,
    documents: [
      { ownerId: 'mat_base', json: { id: 'mat_base', baseColorMapId: 'tex_a' } },
      { ownerId: 'mat_inst', json: { id: 'mat_inst', parentId: 'mat_base', overrides: {} } },
      { ownerId: 'sky_a', json: { id: 'sky_a', imageAssetId: 'tex_eng' } },
      { ownerId: 'eng_mat', json: { id: 'eng_mat', baseColorMapId: 'tex_unused' } },
      {
        ownerId: 'level_one',
        json: {
          actors: [
            { components: [{ materialId: 'mat_inst' }, { materialId: 'mat_inst' }, { assetId: 'mesh_a' }, { materialId: 'mat_gone' }] },
          ],
          scene: { skyboxAssetId: 'sky_a' },
        },
      },
      { ownerId: 'level_two', json: { actors: [{ components: [{ materialId: 'mat_base' }] }] } },
    ],
    characters: [{ id: 'char_a', name: 'Hero', json: { id: 'char_a', meshAssetId: 'mesh_a', settings: { defaultClip: 'anim_a' } } }],
    animations: [{ id: 'anim_a', name: 'Walk', json: { id: 'anim_a', characterId: 'char_a', meshAssetId: 'mesh_a' } }],
    gameSettings: { startingMap: 'one.json' },
  });
}

describe('buildDependencyGraph and the query index', () => {
  const index = createDependencyIndex(sampleGraph());

  it('has a node for every registry asset, character, animation and the Game Settings', () => {
    expect(index.node('tex_a').kind).toBe('texture');
    expect(index.node('char_a').kind).toBe('character');
    expect(index.node('anim_a').kind).toBe('animation');
    expect(index.node(GAME_SETTINGS_NODE_ID).kind).toBe('settings');
  });

  it('follows the chain texture ← material ← instance ← level', () => {
    expect(index.referencersOf('tex_a').map((r) => r.id)).toEqual(['mat_base']);
    expect(index.referencersOf('mat_base').map((r) => r.id).sort()).toEqual(['level_two', 'mat_inst']);
    expect(index.referencersOf('mat_inst').map((r) => r.id)).toEqual(['level_one']);
  });

  it('counts distinct users and total use sites separately', () => {
    expect(index.usageCount('mat_inst')).toBe(1);
    expect(index.usageSites('mat_inst')).toBe(2);
    expect(index.usageCount('mat_base')).toBe(2);
  });

  it('does not double count a field that the registry meta repeats', () => {
    expect(index.dependenciesOf('sky_a').map((d) => [d.id, d.count])).toEqual([['tex_eng', 1]]);
    expect(index.dependenciesOf('mat_inst').map((d) => [d.id, d.count])).toEqual([['mat_base', 1]]);
  });

  it('keeps provenance as a soft link that does not make an asset used', () => {
    const soft = index.referencersOf('mesh_src');
    expect(soft).toHaveLength(1);
    expect(soft[0].soft).toBe(true);
    expect(index.usageCount('mesh_src')).toBe(0);
    expect(index.unused().map((n) => n.id)).toContain('mesh_src');
  });

  it('reports missing references with who holds them', () => {
    expect(index.missingOf('level_one').map((m) => m.id)).toEqual(['mat_gone']);
    const all = index.allMissing();
    expect(all.map((m) => [m.from, m.to])).toEqual([['level_one', 'mat_gone']]);
    expect(index.node('mat_gone')).toBeNull();
  });

  it('resolves the Starting Map to a level, and reports a missing one', () => {
    expect(index.dependenciesOf(GAME_SETTINGS_NODE_ID).map((d) => d.id)).toEqual(['level_one']);
    expect(index.referencersOf('level_one').map((r) => r.id)).toContain(GAME_SETTINGS_NODE_ID);
    const g2 = buildDependencyGraph({ registry: { assets: [] }, gameSettings: { startingMap: 'nope' } });
    expect(createDependencyIndex(g2).allMissing()[0].to).toBe('level-file:nope.json');
  });

  it('links characters and animations to meshes and each other', () => {
    expect(index.dependenciesOf('char_a').map((d) => d.id).sort()).toEqual(['anim_a', 'mesh_a']);
    expect(index.dependenciesOf('anim_a').map((d) => d.id).sort()).toEqual(['char_a', 'mesh_a']);
    expect(index.referencersOf('mesh_a').map((r) => r.id).sort()).toEqual(['anim_a', 'char_a', 'level_one']);
  });

  it('lists unused Project Content only, never entry points or Engine Content', () => {
    const ids = index.unused().map((n) => n.id);
    // tex_unused is used by an engine material, so it is not unused; the engine material itself is
    // Engine Content and is not reported.
    expect(ids).not.toContain('tex_unused');
    expect(ids).not.toContain('eng_mat');
    expect(ids).not.toContain('level_two');
    expect(ids).not.toContain(GAME_SETTINGS_NODE_ID);
    expect(index.unused({ scope: 'engine' }).map((n) => n.id)).toContain('eng_mat');
  });

  it('computes what ships with a level (hard references only)', () => {
    const { ids, missing } = index.closure(['level_one']);
    expect([...ids].sort()).toEqual(['level_one', 'mat_base', 'mat_inst', 'mesh_a', 'sky_a', 'tex_a', 'tex_eng'].sort());
    expect(missing).toEqual(['mat_gone']);
    expect(ids.has('mesh_src')).toBe(false);
    expect(index.closure(['level_one'], { includeSoft: true }).ids.has('mesh_src')).toBe(true);
  });

  it('flags Engine Content that depends on Project Content', () => {
    // The sample's engine material points at a project texture.
    expect(index.scopeViolations()).toEqual([
      { from: 'eng_mat', fromName: 'Engine mat', to: 'tex_unused', toName: 'Spare', keys: ['baseColorMapId'] },
    ]);
    const violating = buildDependencyGraph({
      registry: {
        assets: [
          { id: 'e', kind: 'material', name: 'E', folder: 'Engine Content/Materials' },
          { id: 'p', kind: 'texture', name: 'P', folder: 'Project Content/Textures' },
        ],
      },
      documents: [{ ownerId: 'e', json: { baseColorMapId: 'p' } }],
    });
    expect(createDependencyIndex(violating).scopeViolations()).toEqual([
      { from: 'e', fromName: 'E', to: 'p', toName: 'P', keys: ['baseColorMapId'] },
    ]);
  });

  it('delete impact ignores references from inside the deleted set', () => {
    const one = index.deleteImpact(['mat_inst']);
    expect(one.referencedCount).toBe(1);
    expect(one.items[0].referencers.map((r) => r.id)).toEqual(['level_one']);
    // Deleting the level and the instance together: the instance's only user goes with it, but the
    // level is still the Starting Map in Game Settings.
    const both = index.deleteImpact(['mat_inst', 'level_one']);
    expect(both.items.map((i) => i.id)).toEqual(['level_one']);
    expect(both.items[0].referencers.map((r) => r.id)).toEqual([GAME_SETTINGS_NODE_ID]);
    // Assets only linked by provenance (soft) are free to delete.
    expect(index.deleteImpact(['mesh_src']).referencedCount).toBe(0);
  });

  it('summarizes a delete impact in plain language', () => {
    expect(describeDeleteImpact(index.deleteImpact(['mat_inst']))).toBe('• Inst is used by one');
    expect(describeDeleteImpact(index.deleteImpact(['tex_a']))).toBe('• Brick is used by Base');
    expect(describeDeleteImpact(index.deleteImpact([]))).toBe('');
    expect(describeDeleteImpact(null)).toBe('');
  });

  it('replaces one owner with the live (unsaved) document', () => {
    const graph = sampleGraph();
    const live = withDocumentOverride(graph, {
      ownerId: 'level_one',
      ownerKind: 'level',
      json: { actors: [{ components: [{ materialId: 'mat_base' }, { materialId: 'mat_new_unsaved' }] }] },
    });
    const idx = createDependencyIndex(live);
    expect(idx.dependenciesOf('level_one').map((d) => d.id).sort()).toEqual(['mat_base', 'mat_new_unsaved']);
    expect(idx.missingOf('level_one').map((m) => m.id)).toEqual(['mat_new_unsaved']);
    // The saved graph is untouched.
    expect(createDependencyIndex(graph).dependenciesOf('level_one').map((d) => d.id)).toContain('mat_inst');
  });
});

/**
 * Engine Content must not depend on Project Content; dangling refs should stay empty.
 * Cleared 2026-12-15 (TD remediation): Project fixtures Engine needed were promoted into
 * Engine Content (same ids); geometry placeholder face-material ids got Engine Test Fixture stubs.
 * These maps must stay empty — any new owner fails the growth check below.
 */
const KNOWN_DANGLING = {};
const KNOWN_SCOPE_VIOLATIONS = {};

function countBy(items, keyFn) {
  const out = {};
  for (const it of items) out[keyFn(it)] = (out[keyFn(it)] || 0) + 1;
  return out;
}

function expectNoGrowth(actual, baseline, label) {
  for (const [owner, n] of Object.entries(actual)) {
    expect(baseline[owner], `${label}: new owner ${owner}`).toBeDefined();
    expect(n, `${label}: ${owner} grew`).toBeLessThanOrEqual(baseline[owner]);
  }
}

describe('nodeReport (Find References view model)', () => {
  const index = createDependencyIndex(sampleGraph());

  it('orders users by use, hard before provenance, and separates missing', () => {
    const report = nodeReport(index, 'mesh_a');
    // Equal use counts fall back to name order: Hero, one, Walk.
    expect(report.usedBy.map((r) => r.id)).toEqual(['char_a', 'level_one', 'anim_a']);
    // A higher use count sorts first, and provenance (soft) sorts last.
    expect(nodeReport(index, 'mat_inst').uses.map((u) => u.id)).toEqual(['mat_base']);
    expect(nodeReport(index, 'mesh_src').usedBy.every((r) => r.soft)).toBe(true);
    expect(report.usageCount).toBe(3);
    const level = nodeReport(index, 'level_one');
    expect(level.missing.map((m) => m.id)).toEqual(['mat_gone']);
    expect(level.uses.map((u) => u.id)).not.toContain('mat_gone');
  });

  it('flags an unused asset but never an entry point', () => {
    expect(nodeReport(index, 'mesh_src').unused).toBe(true);
    expect(nodeReport(index, 'level_two').unused).toBe(false);
    expect(nodeReport(index, 'nope').node).toBeNull();
    expect(nodeReport(index, 'nope').unused).toBe(false);
  });

  it('warns when Engine Content uses Project Content', () => {
    expect(nodeReport(index, 'eng_mat').scopeWarnings.map((w) => w.id)).toEqual(['tex_unused']);
    expect(nodeReport(index, 'mat_base').scopeWarnings).toEqual([]);
  });

  it('marks material instances', () => {
    expect(index.node('mat_inst').isInstance).toBe(true);
    expect(index.node('mat_base').isInstance).toBeUndefined();
  });
});

describe('the shipped project', () => {
  async function scan() {
    const registry = JSON.parse(fs.readFileSync(path.join(ASSETS, 'registry.json'), 'utf8'));
    return scanAssetReferences({
      registry,
      assetsDir: ASSETS,
      charactersDir: path.join(ROOT, 'public', 'characters'),
      animationsDir: path.join(ROOT, 'public', 'animations'),
    });
  }

  it('reads every document and has no dangling references', async () => {
    const graph = await scan();
    const index = createDependencyIndex(graph);
    expect(graph.unreadable).toEqual([]);
    expect(index.summary().nodes).toBeGreaterThan(150);
    const dangling = countBy(index.allMissing(), (m) => m.from);
    expectNoGrowth(dangling, KNOWN_DANGLING, 'dangling');
    expect(dangling).toEqual({});
  });

  it('tracks every asset id that appears in any document (no untracked reference key)', async () => {
    const graph = await scan();
    const nodeIds = new Set(graph.nodes.map((n) => n.id));
    const edgeSet = new Set(graph.edges.map((e) => `${e.from}>${e.to}`));
    const registry = JSON.parse(fs.readFileSync(path.join(ASSETS, 'registry.json'), 'utf8'));

    const docs = [];
    for (const a of registry.assets) {
      if (!String(a.path || '').toLowerCase().endsWith('.json') || a.path.startsWith('previews/')) continue;
      const file = path.join(ASSETS, a.path);
      if (fs.existsSync(file)) docs.push({ owner: a.id, json: JSON.parse(fs.readFileSync(file, 'utf8')) });
      if (a.meta && typeof a.meta === 'object') docs.push({ owner: a.id, json: a.meta });
    }
    for (const dir of ['characters', 'animations']) {
      for (const f of fs.readdirSync(path.join(ROOT, 'public', dir))) {
        if (!f.endsWith('.json') || f === 'index.json') continue;
        const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', dir, f), 'utf8'));
        docs.push({ owner: json.id, json });
      }
    }
    const mapsDir = path.join(ROOT, 'public', 'characters', 'maps');
    if (fs.existsSync(mapsDir)) {
      for (const f of fs.readdirSync(mapsDir)) {
        if (!f.endsWith('.json')) continue;
        const id = f.slice(0, -'.json'.length);
        docs.push({ owner: id, json: JSON.parse(fs.readFileSync(path.join(mapsDir, f), 'utf8')) });
      }
    }
    const prefabsDir = path.join(ROOT, 'public', 'characters', 'prefabs');
    if (fs.existsSync(prefabsDir)) {
      for (const f of fs.readdirSync(prefabsDir)) {
        if (!f.endsWith('.json')) continue;
        const prefabId = f.slice(0, -'.json'.length);
        const owner = prefabId.startsWith('prefab_') ? prefabId.slice('prefab_'.length) : prefabId;
        docs.push({ owner, json: JSON.parse(fs.readFileSync(path.join(prefabsDir, f), 'utf8')) });
      }
    }

    const untracked = [];
    const walk = (node, key, doc) => {
      if (typeof node === 'string') {
        // `id` / `name` values are the document's own identity, not references.
        if (key === 'id' || key === 'name') return;
        if (nodeIds.has(node) && node !== doc.owner && !edgeSet.has(`${doc.owner}>${node}`)) {
          untracked.push(`${doc.owner} ${key} -> ${node}`);
        }
        return;
      }
      if (Array.isArray(node)) { node.forEach((v) => walk(v, key, doc)); return; }
      if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, k, doc);
    };
    for (const d of docs) walk(d.json, '', d);
    expect([...new Set(untracked)]).toEqual([]);
  });

  it('has no Engine → Project dependencies', async () => {
    const index = createDependencyIndex(await scan());
    const scope = countBy(index.scopeViolations(), (v) => v.from);
    expectNoGrowth(scope, KNOWN_SCOPE_VIOLATIONS, 'scope');
    expect(scope).toEqual({});
    expect(index.scopeViolations()).toEqual([]);
  });

  it('every Project Content level has a complete, loadable closure', async () => {
    const graph = await scan();
    const index = createDependencyIndex(graph);
    const levels = graph.nodes.filter((n) => n.kind === 'level' && n.scope === 'project');
    expect(levels.length).toBeGreaterThan(3);
    for (const level of levels) {
      const { ids, missing } = index.closure([level.id]);
      expect(missing, `${level.name} has missing references`).toEqual([]);
      expect(ids.has(level.id)).toBe(true);
    }
  });
});
