/**
 * Line Producer Phase 3A display-name apply.
 * All writes use isolated temp asset roots — never public/assets or BloodBound.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { planLineProducerApply } from '../assets/lineProducerApply.js';
import { generateLineProducerProposals } from '../assets/lineProducerGenerate.js';
import { defaultLineProducerRules } from '../assets/lineProducerRules.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex } from '../assets/assetDependencies.js';
import {
  __testFailNextWriteRegistry,
  __testResetAssetRoots,
  __testSetAssetRoots,
  createMaterialAssetFromDefinition,
  importTextureBuffer,
  readRegistry,
  renameAssetDisplayName,
} from '../../vite-plugins/assetFileApi.js';
import { createParticleAsset } from '../../vite-plugins/assetResourceOps.js';
import {
  applyLineProducerDisplayNames,
  recoverPendingLineProducerOps,
  undoLineProducerDisplayNames,
} from '../../vite-plugins/lineProducerApplyApi.js';
import {
  LINE_PRODUCER_APPLY_JOURNAL,
  LINE_PRODUCER_LAST_APPLY,
  readLineProducerLastApply,
  writeLineProducerApplyJournal,
} from '../../vite-plugins/lineProducerApplyJournal.js';
import { startDevApi } from './helpers/devApiHarness.js';
import { lineProducerApplyApiPlugin } from '../../vite-plugins/lineProducerApplyApi.js';
import {
  __testResetProjectsWorkspace,
  __testSetProjectsWorkspace,
  getActiveProject,
  setActiveDefaultProject,
  setActiveProjectByDir,
} from '../../vite-plugins/projectWorkspace.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Line Producer apply planner', () => {
  const rows = [
    {
      id: 'tex_a',
      kind: 'texture',
      name: 'Crate',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_a.png',
    },
    {
      id: 'tex_b',
      kind: 'texture',
      name: 'Barrel',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_b.png',
    },
  ];
  const registryAssets = [
    ...rows,
    {
      id: 'lvl_room',
      kind: 'level',
      name: 'Room',
      folder: 'Project Content/Levels',
      path: 'Project Content/Levels/room.json',
    },
  ];

  it('plans only checked rename and folder changes', () => {
    const plan = planLineProducerApply({
      rows,
      proposals: {
        tex_a: { proposedName: 'Wooden Crate', proposedFolder: 'Project Content/Textures/Props' },
        tex_b: { proposedName: 'Keg', proposedFolder: 'Project Content/Textures' },
      },
      selectedIds: ['tex_a'],
      registryAssets,
      registryFolders: ['Project Content/Textures'],
    });
    expect(plan.changes.map((item) => item.id)).toEqual(['tex_a']);
    expect(plan.changes[0].proposedName).toBe('Wooden Crate');
    expect(plan.changes[0].proposedFolder).toBe('Project Content/Textures/Props');
    expect(plan.changes[0].move).toBe(true);
    expect(plan.foldersToCreate).toContain('Project Content/Textures/Props');
    expect(plan.canApply).toBe(true);
  });

  it('does not let an existing unrelated conflict block a valid selected rename', () => {
    const conflictRows = [
      { ...rows[0], name: 'Crate' },
      { ...rows[1], id: 'tex_c', name: 'Crate', path: 'Project Content/Textures/tex_c.png' },
      rows[1],
    ];
    const plan = planLineProducerApply({
      rows: conflictRows,
      proposals: { tex_b: { proposedName: 'Keg', proposedFolder: 'Project Content/Textures' } },
      selectedIds: ['tex_b'],
      registryAssets: conflictRows,
    });
    expect(plan.canApply).toBe(true);
    expect(plan.changes[0].proposedName).toBe('Keg');
  });

  it('blocks a newly introduced conflict against the complete registry', () => {
    const plan = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Room', proposedFolder: 'Project Content/Textures' } },
      selectedIds: ['tex_a'],
      registryAssets: [
        ...registryAssets,
        { id: 'lvl_dup', name: 'Room', folder: 'Project Content/Textures', path: 'Project Content/Levels/dup.json', kind: 'level' },
      ],
    });
    expect(plan.canApply).toBe(false);
    expect(plan.blocked[0].reason).toMatch(/conflict/i);
  });
});

describe('Line Producer numbering groups', () => {
  it('assigns numbers inside matching destination-folder name groups', () => {
    const rules = defaultLineProducerRules();
    rules.types.texture.numbering = { enabled: true, pad: 2, start: 1 };
    rules.types.texture.namingFormat = 'title';
    const generated = generateLineProducerProposals([
      {
        id: 'tex_b', kind: 'texture', name: 'Wood Planks', folder: 'Project Content/Textures',
        originalName: '', tags: [], provider: '', prompt: '', needsReview: false, asset: {},
      },
      {
        id: 'tex_a', kind: 'texture', name: 'Wood Planks', folder: 'Project Content/Textures',
        originalName: '', tags: [], provider: '', prompt: '', needsReview: false, asset: {},
      },
      {
        id: 'tex_c', kind: 'texture', name: 'Stone Wall', folder: 'Project Content/Textures',
        originalName: '', tags: [], provider: '', prompt: '', needsReview: false, asset: {},
      },
    ], rules);
    expect(generated.tex_a.proposedName).toBe('T_Wood_Planks_01');
    expect(generated.tex_b.proposedName).toBe('T_Wood_Planks_02');
    expect(generated.tex_c.proposedName).toBe('T_Stone_Wall_01');
  });
});

describe('Line Producer display-name apply writes', () => {
  let dir = null;

  async function freshRoot() {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-apply-'));
    __testSetAssetRoots(dir);
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures'), { recursive: true });
    await fs.mkdir(path.join(dir, 'Project Content', 'Materials'), { recursive: true });
    await fs.mkdir(path.join(dir, 'Project Content', 'Particles'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: ['Project Content/Textures'], folderMeta: {}, assets: [] })}\n`,
    );
    return dir;
  }

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  it('renames one and many display names while keeping ids, paths, and folders', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate' });
    const second = await importTextureBuffer(PNG, 'barrel.png', { name: 'Barrel' });
    const before = await readRegistry();
    const crate = before.assets.find((asset) => asset.id === first.asset.id);
    const barrel = before.assets.find((asset) => asset.id === second.asset.id);
    const result = await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [
        { id: crate.id, expectedName: 'Crate', proposedName: 'Wooden Crate' },
        { id: barrel.id, expectedName: 'Barrel', proposedName: 'Oak Barrel' },
      ],
    });
    expect(result.applied).toHaveLength(2);
    const after = await readRegistry();
    const nextCrate = after.assets.find((asset) => asset.id === crate.id);
    const nextBarrel = after.assets.find((asset) => asset.id === barrel.id);
    expect(nextCrate.name).toBe('Wooden Crate');
    expect(nextBarrel.name).toBe('Oak Barrel');
    expect(nextCrate.path).toBe(crate.path);
    expect(nextCrate.folder).toBe(crate.folder);
    expect(nextCrate.originalName).toBe(crate.originalName);
    expect(nextCrate.tags).toEqual(crate.tags);
    await fs.access(path.join(dir, ...crate.path.split('/')));
  });

  it('syncs definition JSON names for materials and particles', async () => {
    await freshRoot();
    const material = await createMaterialAssetFromDefinition({
      name: 'Oak',
      folder: 'Project Content/Materials',
    });
    const particle = await createParticleAsset({
      name: 'Dust',
      folder: 'Project Content/Particles',
    });
    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [
        { id: material.asset.id, expectedName: 'Oak', proposedName: 'M_Oak' },
        { id: particle.asset.id, expectedName: 'Dust', proposedName: 'P_Dust' },
      ],
    });
    const materialDef = JSON.parse(await fs.readFile(path.join(dir, ...material.asset.path.split('/')), 'utf8'));
    const particleDef = JSON.parse(await fs.readFile(path.join(dir, ...particle.asset.path.split('/')), 'utf8'));
    expect(materialDef.name).toBe('M_Oak');
    expect(particleDef.name).toBe('P_Dust');
    const registry = await readRegistry();
    expect(registry.assets.find((asset) => asset.id === material.asset.id).name).toBe('M_Oak');
  });

  it('rejects a stale expected name and can rename an Engine Content asset', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate' });
    await expect(applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: asset.id, expectedName: 'Old Crate', proposedName: 'Wooden Crate' }],
    })).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });

    await fs.mkdir(path.join(dir, 'Engine Content', 'Textures'), { recursive: true });
    await fs.writeFile(path.join(dir, 'Engine Content', 'Textures', 'tex_engine.png'), PNG);
    const registry = await readRegistry();
    registry.folders = [...(registry.folders || []), 'Engine Content', 'Engine Content/Textures'];
    registry.assets.push({
      id: 'tex_engine',
      kind: 'texture',
      name: 'Engine Wall',
      folder: 'Engine Content/Textures',
      path: 'Engine Content/Textures/tex_engine.png',
    });
    await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify(registry)}\n`);
    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: 'tex_engine', expectedName: 'Engine Wall', proposedName: 'T_Engine_Wall' }],
    });
    expect((await readRegistry()).assets.find((item) => item.id === 'tex_engine').name).toBe('T_Engine_Wall');
  });

  it('rolls back definition names when the registry write fails', async () => {
    await freshRoot();
    const material = await createMaterialAssetFromDefinition({
      name: 'Oak',
      folder: 'Project Content/Materials',
    });
    __testFailNextWriteRegistry();
    await expect(applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: material.asset.id, expectedName: 'Oak', proposedName: 'M_Oak' }],
    })).rejects.toThrow(/registry write failed/i);
    const definition = JSON.parse(await fs.readFile(path.join(dir, ...material.asset.path.split('/')), 'utf8'));
    expect(definition.name).toBe('Oak');
    expect((await readRegistry()).assets.find((asset) => asset.id === material.asset.id).name).toBe('Oak');
  });

  it('recovers an interrupted apply without overwriting a newer unrelated name', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate' });
    const second = await importTextureBuffer(PNG, 'barrel.png', { name: 'Barrel' });
    await renameAssetDisplayName(first.asset.id, 'Wooden Crate');
    await writeLineProducerApplyJournal({
      schemaVersion: 1,
      projectId: getActiveProject().id,
      operationId: 'lp_interrupt',
      state: 'pending',
      createdAt: Date.now(),
      changes: [{
        id: first.asset.id,
        kind: 'texture',
        path: first.asset.path,
        folder: first.asset.folder,
        beforeName: 'Crate',
        afterName: 'Wooden Crate',
      }],
    });
    await renameAssetDisplayName(second.asset.id, 'Later Barrel');
    await recoverPendingLineProducerOps();
    const registry = await readRegistry();
    expect(registry.assets.find((asset) => asset.id === first.asset.id).name).toBe('Wooden Crate');
    expect(registry.assets.find((asset) => asset.id === second.asset.id).name).toBe('Later Barrel');
    expect(await readLineProducerLastApply()).toMatchObject({ operationId: 'lp_interrupt' });
    await expect(fs.access(path.join(dir, LINE_PRODUCER_APPLY_JOURNAL))).rejects.toThrow();
  });

  it('rolls back a partial interrupted batch and leaves newer unrelated names alone', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate' });
    const second = await importTextureBuffer(PNG, 'barrel.png', { name: 'Barrel' });
    const third = await importTextureBuffer(PNG, 'chest.png', { name: 'Chest' });
    await renameAssetDisplayName(first.asset.id, 'Wooden Crate');
    await writeLineProducerApplyJournal({
      schemaVersion: 1,
      projectId: getActiveProject().id,
      operationId: 'lp_partial',
      state: 'pending',
      createdAt: Date.now(),
      changes: [
        {
          id: first.asset.id,
          kind: 'texture',
          path: first.asset.path,
          folder: first.asset.folder,
          beforeName: 'Crate',
          afterName: 'Wooden Crate',
        },
        {
          id: second.asset.id,
          kind: 'texture',
          path: second.asset.path,
          folder: second.asset.folder,
          beforeName: 'Barrel',
          afterName: 'Oak Barrel',
        },
      ],
    });
    await renameAssetDisplayName(third.asset.id, 'Later Chest');
    await recoverPendingLineProducerOps();
    const registry = await readRegistry();
    expect(registry.assets.find((asset) => asset.id === first.asset.id).name).toBe('Crate');
    expect(registry.assets.find((asset) => asset.id === first.asset.id).path).toBe(first.asset.path);
    expect(registry.assets.find((asset) => asset.id === second.asset.id).name).toBe('Barrel');
    expect(registry.assets.find((asset) => asset.id === third.asset.id).name).toBe('Later Chest');
    expect(await readLineProducerLastApply()).toBeNull();
    await expect(fs.access(path.join(dir, LINE_PRODUCER_APPLY_JOURNAL))).rejects.toThrow();
  });

  it('undoes the last apply after reopen and refuses undo after a later rename', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate' });
    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: asset.id, expectedName: 'Crate', proposedName: 'Wooden Crate' }],
    });
    const root = dir;
    __testResetAssetRoots();
    __testSetAssetRoots(root);
    await undoLineProducerDisplayNames({ projectId: getActiveProject().id });
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).name).toBe('Crate');
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).path).toBe(asset.path);

    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: asset.id, expectedName: 'Crate', proposedName: 'Wooden Crate' }],
    });
    const other = await importTextureBuffer(PNG, 'barrel.png', { name: 'Barrel' });
    await renameAssetDisplayName(other.asset.id, 'Keg');
    await undoLineProducerDisplayNames({ projectId: getActiveProject().id });
    const afterUnrelated = await readRegistry();
    expect(afterUnrelated.assets.find((item) => item.id === asset.id).name).toBe('Crate');
    expect(afterUnrelated.assets.find((item) => item.id === other.asset.id).name).toBe('Keg');

    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: asset.id, expectedName: 'Crate', proposedName: 'Wooden Crate' }],
    });
    await renameAssetDisplayName(asset.id, 'Handmade Crate');
    await expect(undoLineProducerDisplayNames({ projectId: getActiveProject().id }))
      .rejects.toMatchObject({ code: 'UNDO_STATE_MISMATCH' });
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).name).toBe('Handmade Crate');
  });

  it('keeps dependency edges after a display-name apply', async () => {
    await freshRoot();
    const texture = await importTextureBuffer(PNG, 'oak.png', { name: 'Oak' });
    const material = await createMaterialAssetFromDefinition({
      name: 'Oak Mat',
      folder: 'Project Content/Materials',
      baseColorMapId: texture.asset.id,
    });
    const beforeRegistry = await readRegistry();
    const beforeIndex = createDependencyIndex(await scanAssetReferences({
      registry: beforeRegistry,
      assetsDir: dir,
    }));
    await applyLineProducerDisplayNames({
      projectId: getActiveProject().id,
      changes: [{ id: texture.asset.id, expectedName: 'Oak', proposedName: 'T_Oak' }],
    });
    const afterRegistry = await readRegistry();
    const afterIndex = createDependencyIndex(await scanAssetReferences({
      registry: afterRegistry,
      assetsDir: dir,
    }));
    expect(afterIndex.referencersOf(texture.asset.id).map((item) => item.id).sort())
      .toEqual(beforeIndex.referencersOf(texture.asset.id).map((item) => item.id).sort());
    expect(afterIndex.referencersOf(texture.asset.id).map((item) => item.id)).toContain(material.asset.id);
    expect(afterRegistry.assets.find((asset) => asset.id === material.asset.id).path).toBe(material.asset.path);
  });
});

describe('Line Producer apply project isolation', () => {
  let tmpRoot = null;
  let api = null;

  async function writeFixture(dir, slug, name) {
    await fs.mkdir(path.join(dir, 'assets', 'Project Content', 'Textures'), { recursive: true });
    await fs.writeFile(path.join(dir, 'project.json'), JSON.stringify({
      schemaVersion: 1,
      name: slug,
      slug,
    }));
    await fs.writeFile(
      path.join(dir, 'assets', 'registry.json'),
      JSON.stringify({
        schemaVersion: 1,
        folders: ['Project Content/Textures'],
        folderMeta: {},
        assets: [{
          id: 'tex_keep',
          kind: 'texture',
          name,
          folder: 'Project Content/Textures',
          path: 'Project Content/Textures/tex_keep.png',
          originalName: 'keep.png',
          tags: [],
          meta: {},
        }],
      }),
    );
    await fs.writeFile(path.join(dir, 'assets', 'Project Content', 'Textures', 'tex_keep.png'), PNG);
  }

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-apply-proj-'));
    await __testSetProjectsWorkspace({
      projectsDir: path.join(tmpRoot, 'projects'),
      activeFile: path.join(tmpRoot, 'active-project.json'),
    });
    api = await startDevApi(lineProducerApplyApiPlugin());
  });

  afterEach(async () => {
    if (api) await api.close();
    api = null;
    await setActiveDefaultProject();
    __testResetProjectsWorkspace();
    __testResetAssetRoots();
    if (tmpRoot) {
      await fs.rm(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      tmpRoot = null;
    }
  });

  it('rejects a mismatched project and never writes the other project', async () => {
    const alpha = path.join(tmpRoot, 'alpha');
    const beta = path.join(tmpRoot, 'beta');
    await writeFixture(alpha, 'alpha', 'Alpha Crate');
    await writeFixture(beta, 'beta', 'Beta Crate');
    await setActiveProjectByDir(alpha);
    __testSetAssetRoots(path.join(alpha, 'assets'));
    const mismatch = await api.request('/api/line-producer-apply', {
      method: 'POST',
      body: {
        projectId: 'beta',
        changes: [{ id: 'tex_keep', expectedName: 'Alpha Crate', proposedName: 'Renamed' }],
      },
    });
    expect(mismatch.status).toBe(409);
    expect(JSON.parse(await fs.readFile(path.join(alpha, 'assets', 'registry.json'), 'utf8')).assets[0].name)
      .toBe('Alpha Crate');

    const applied = await api.request('/api/line-producer-apply', {
      method: 'POST',
      body: {
        projectId: 'alpha',
        changes: [{ id: 'tex_keep', expectedName: 'Alpha Crate', proposedName: 'Alpha Named' }],
      },
    });
    expect(applied.json, JSON.stringify(applied.json)).toMatchObject({ ok: true });
    expect(applied.status).toBe(200);
    await setActiveProjectByDir(beta);
    __testSetAssetRoots(path.join(beta, 'assets'));
    expect(JSON.parse(await fs.readFile(path.join(beta, 'assets', 'registry.json'), 'utf8')).assets[0].name)
      .toBe('Beta Crate');
    const undoBeta = await api.request('/api/line-producer-apply', {
      method: 'POST',
      body: { projectId: 'beta', action: 'undo' },
    });
    expect(undoBeta.status).toBe(400);
    await setActiveProjectByDir(alpha);
    __testSetAssetRoots(path.join(alpha, 'assets'));
    expect(JSON.parse(await fs.readFile(path.join(alpha, 'assets', 'registry.json'), 'utf8')).assets[0].name)
      .toBe('Alpha Named');
    const lastApply = JSON.parse(await fs.readFile(path.join(alpha, 'assets', LINE_PRODUCER_LAST_APPLY), 'utf8'));
    expect(lastApply.changes[0].afterName).toBe('Alpha Named');
  });
});
