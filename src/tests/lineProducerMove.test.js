/**
 * Line Producer Phase 3B folder create and physical moves.
 * All writes use isolated temp asset roots — never public/assets or BloodBound.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { planLineProducerApply } from '../assets/lineProducerApply.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex } from '../assets/assetDependencies.js';
import {
  __testFailNextWriteRegistry,
  __testResetAssetRoots,
  __testSetAssetRoots,
  createMaterialAssetFromDefinition,
  importMeshBuffer,
  importTextureBuffer,
  readRegistry,
} from '../../vite-plugins/assetFileApi.js';
import { createPrefabAsset } from '../../vite-plugins/assetResourceOps.js';
import {
  applyLineProducerChanges,
  recoverPendingLineProducerOps,
  undoLineProducerChanges,
} from '../../vite-plugins/lineProducerApplyApi.js';
import {
  readLineProducerLastApply,
  writeLineProducerApplyJournal,
} from '../../vite-plugins/lineProducerApplyJournal.js';
import { recoverPendingFolderOps } from '../../vite-plugins/assetRegistryCore.js';
import { getActiveProject } from '../../vite-plugins/projectWorkspace.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Line Producer move planner', () => {
  it('plans a folder-only move and a combined rename plus move', () => {
    const rows = [
      {
        id: 'tex_a',
        kind: 'texture',
        name: 'Crate',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_a.png',
      },
    ];
    const folderOnly = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Crate', proposedFolder: 'Project Content/Textures/Props' } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures'],
    });
    expect(folderOnly.canApply).toBe(true);
    expect(folderOnly.moveCount).toBe(1);
    expect(folderOnly.renameCount).toBe(0);
    expect(folderOnly.changes[0].nextPath).toBe('Project Content/Textures/Props/tex_a.png');

    const combined = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'T_Crate', proposedFolder: 'Project Content/Textures/Props/Wood' } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures'],
    });
    expect(combined.renameCount).toBe(1);
    expect(combined.moveCount).toBe(1);
    expect(combined.foldersToCreate).toEqual([
      'Project Content/Textures/Props',
      'Project Content/Textures/Props/Wood',
    ]);
  });

  it('evaluates display-name conflicts in the destination folder', () => {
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
        name: 'Crate',
        folder: 'Project Content/Textures/Props',
        path: 'Project Content/Textures/Props/tex_b.png',
      },
    ];
    const plan = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Crate', proposedFolder: 'Project Content/Textures/Props' } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures', 'Project Content/Textures/Props'],
    });
    expect(plan.canApply).toBe(false);
    expect(plan.blocked[0].reason).toMatch(/conflict/i);
  });

  it('reuses an existing folder case and rejects Engine, hidden, reserved, and long destinations', () => {
    const rows = [{
      id: 'tex_a',
      kind: 'texture',
      name: 'Crate',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_a.png',
    }];
    const reused = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Crate', proposedFolder: 'Project Content/Textures/props' } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures', 'Project Content/Textures/Props'],
    });
    expect(reused.canApply).toBe(true);
    expect(reused.changes[0].proposedFolder).toBe('Project Content/Textures/Props');
    expect(reused.foldersToCreate).toEqual([]);

    const unlockedProjectCrossRoot = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Crate', proposedFolder: 'Engine Content/Textures' } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures', 'Engine Content/Textures'],
    });
    expect(unlockedProjectCrossRoot.canApply).toBe(true);
    expect(unlockedProjectCrossRoot.changes[0].proposedFolder).toBe('Engine Content/Textures');

    const lockedCrossRoot = planLineProducerApply({
      rows,
      proposals: { tex_a: { proposedName: 'Crate', proposedFolder: 'Engine Content/Textures', rootLocked: true } },
      selectedIds: ['tex_a'],
      registryAssets: rows,
      registryFolders: ['Project Content/Textures', 'Engine Content/Textures'],
    });
    expect(lockedCrossRoot.canApply).toBe(false);
    expect(lockedCrossRoot.blocked[0].reason).toMatch(/Unlock this asset/);

    const engineRows = [{
      id: 'tex_engine',
      kind: 'texture',
      name: 'Engine Wall',
      folder: 'Engine Content/Textures',
      path: 'Engine Content/Textures/tex_engine.png',
    }];
    const lockedEngineCrossRoot = planLineProducerApply({
      rows: engineRows,
      proposals: { tex_engine: { proposedName: 'Engine Wall', proposedFolder: 'Project Content/Textures' } },
      selectedIds: ['tex_engine'],
      registryAssets: engineRows,
      registryFolders: ['Project Content/Textures', 'Engine Content/Textures'],
    });
    expect(lockedEngineCrossRoot.canApply).toBe(false);
    expect(lockedEngineCrossRoot.blocked[0].reason).toMatch(/Unlock this asset/);

    for (const folder of [
      'Project Content/Textures/.hidden',
      'Project Content/Textures/CON',
      `Project Content/Textures/${'A'.repeat(200)}`,
    ]) {
      const plan = planLineProducerApply({
        rows,
        proposals: { tex_a: { proposedName: 'Crate', proposedFolder: folder } },
        selectedIds: ['tex_a'],
        registryAssets: rows,
        registryFolders: ['Project Content/Textures'],
      });
      expect(plan.canApply).toBe(false);
      expect(plan.blocked.length).toBeGreaterThan(0);
    }
  });
});

describe('Line Producer move writes', () => {
  let dir = null;

  async function freshRoot() {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-move-'));
    __testSetAssetRoots(dir);
    for (const folder of ['Textures', 'Meshes', 'Materials', 'Prefabs']) {
      await fs.mkdir(path.join(dir, 'Project Content', folder), { recursive: true });
    }
    await fs.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({
        schemaVersion: 1,
        folders: [
          'Project Content/Textures',
          'Project Content/Meshes',
          'Project Content/Materials',
          'Project Content/Prefabs',
        ],
        folderMeta: {},
        assets: [],
      })}\n`,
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

  function projectId() {
    return getActiveProject().id;
  }

  it('moves one and many assets, creates nested folders, and keeps ids and basenames', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'crate.png', { name: 'Crate', folder: 'Project Content/Textures' });
    const second = await importTextureBuffer(PNG, 'barrel.png', { name: 'Barrel', folder: 'Project Content/Textures' });
    const result = await applyLineProducerChanges({
      projectId: projectId(),
      changes: [
        {
          id: first.asset.id,
          expectedName: 'Crate',
          expectedFolder: first.asset.folder,
          expectedPath: first.asset.path,
          proposedName: 'T_Crate',
          proposedFolder: 'Project Content/Textures/Props/Wood',
        },
        {
          id: second.asset.id,
          expectedName: 'Barrel',
          expectedFolder: second.asset.folder,
          expectedPath: second.asset.path,
          proposedName: 'Barrel',
          proposedFolder: 'Project Content/Textures/Props',
        },
      ],
    });
    expect(result.applied).toHaveLength(2);
    const after = await readRegistry();
    const crate = after.assets.find((asset) => asset.id === first.asset.id);
    const barrel = after.assets.find((asset) => asset.id === second.asset.id);
    expect(crate.id).toBe(first.asset.id);
    expect(path.basename(crate.path)).toBe(path.basename(first.asset.path));
    expect(crate.folder).toBe('Project Content/Textures/Props/Wood');
    expect(crate.name).toBe('T_Crate');
    expect(crate.originalName).toBe(first.asset.originalName);
    expect(barrel.folder).toBe('Project Content/Textures/Props');
    await fs.access(path.join(dir, ...crate.path.split('/')));
    await fs.access(path.join(dir, 'Project Content', 'Textures', 'Props', 'Wood'));
    await expect(fs.access(path.join(dir, ...first.asset.path.split('/')))).rejects.toThrow();
  });

  it('moves into an existing folder and syncs material and prefab definition names', async () => {
    await freshRoot();
    await fs.mkdir(path.join(dir, 'Project Content', 'Materials', 'Wood'), { recursive: true });
    const registry = await readRegistry();
    registry.folders.push('Project Content/Materials/Wood');
    await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify(registry)}\n`);
    const material = await createMaterialAssetFromDefinition({
      name: 'Oak',
      folder: 'Project Content/Materials',
    });
    const prefab = await createPrefabAsset({
      name: 'Crate Prefab',
      folder: 'Project Content/Prefabs',
    });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [
        {
          id: material.asset.id,
          expectedName: 'Oak',
          expectedFolder: material.asset.folder,
          expectedPath: material.asset.path,
          proposedName: 'M_Oak',
          proposedFolder: 'Project Content/Materials/Wood',
        },
        {
          id: prefab.asset.id,
          expectedName: 'Crate Prefab',
          expectedFolder: prefab.asset.folder,
          expectedPath: prefab.asset.path,
          proposedName: 'PF_Crate',
          proposedFolder: 'Project Content/Prefabs',
        },
      ],
    });
    const next = await readRegistry();
    const moved = next.assets.find((asset) => asset.id === material.asset.id);
    expect(moved.folder).toBe('Project Content/Materials/Wood');
    const materialDef = JSON.parse(await fs.readFile(path.join(dir, ...moved.path.split('/')), 'utf8'));
    const prefabAfter = next.assets.find((asset) => asset.id === prefab.asset.id);
    const prefabDef = JSON.parse(await fs.readFile(path.join(dir, ...prefabAfter.path.split('/')), 'utf8'));
    expect(materialDef.name).toBe('M_Oak');
    expect(prefabDef.name).toBe('PF_Crate');
  });

  it('rejects destination collisions, unregistered files, missing sources, locked root moves, and loose GLTF', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'src.png', { name: 'Src', folder: 'Project Content/Textures' });
    const second = await importTextureBuffer(PNG, 'other.png', { name: 'Other', folder: 'Project Content/Textures' });
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures', 'Props'), { recursive: true });
    const registry = await readRegistry();
    registry.folders.push('Project Content/Textures/Props');
    const occupant = registry.assets.find((asset) => asset.id === second.asset.id);
    const destRel = `Project Content/Textures/Props/${path.basename(first.asset.path)}`;
    await fs.copyFile(path.join(dir, ...first.asset.path.split('/')), path.join(dir, ...destRel.split('/')));
    occupant.folder = 'Project Content/Textures/Props';
    occupant.path = destRel;
    await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify(registry)}\n`);
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: first.asset.id,
        expectedName: 'Src',
        expectedFolder: first.asset.folder,
        expectedPath: first.asset.path,
        proposedName: 'Src',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toThrow(/already exists|destination|conflict/i);

    await fs.unlink(path.join(dir, ...destRel.split('/')));
    occupant.folder = 'Project Content/Textures';
    occupant.path = second.asset.path;
    await fs.writeFile(path.join(dir, ...second.asset.path.split('/')), PNG);
    await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify({
      ...registry,
      assets: registry.assets.map((asset) => (
        asset.id === second.asset.id
          ? { ...asset, folder: 'Project Content/Textures', path: second.asset.path }
          : asset
      )),
    })}\n`);
    await fs.writeFile(path.join(dir, ...destRel.split('/')), Buffer.from('loose'));
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: first.asset.id,
        expectedName: 'Src',
        expectedFolder: first.asset.folder,
        expectedPath: first.asset.path,
        proposedName: 'Src',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toThrow(/unregistered|already/i);
    expect(await fs.readFile(path.join(dir, ...destRel.split('/')), 'utf8')).toBe('loose');

    await fs.unlink(path.join(dir, ...first.asset.path.split('/')));
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: first.asset.id,
        expectedName: 'Src',
        expectedFolder: first.asset.folder,
        expectedPath: first.asset.path,
        proposedName: 'Src',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toThrow(/missing/i);

    const engineRegistry = await readRegistry();
    engineRegistry.assets.push({
      id: 'tex_engine',
      kind: 'texture',
      name: 'Engine Wall',
      folder: 'Engine Content/Textures',
      path: 'Engine Content/Textures/tex_engine.png',
    });
    await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify(engineRegistry)}\n`);
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: 'tex_engine',
        expectedName: 'Engine Wall',
        proposedName: 'Engine Wall',
        proposedFolder: 'Project Content/Textures',
      }],
    })).rejects.toThrow(/Unlock this asset/i);

    const gltf = await importMeshBuffer(Buffer.from(JSON.stringify({
      asset: { version: '2.0' },
      buffers: [{ uri: 'mesh.bin', byteLength: 4 }],
    })), {
      originalName: 'loose.gltf',
      name: 'Loose',
      folder: 'Project Content/Meshes',
    });
    await fs.writeFile(path.join(dir, 'Project Content', 'Meshes', 'mesh.bin'), Buffer.from([0, 0, 0, 0]));
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: gltf.asset.id,
        expectedName: 'Loose',
        expectedFolder: gltf.asset.folder,
        expectedPath: gltf.asset.path,
        proposedName: 'Loose',
        proposedFolder: 'Project Content/Meshes/Props',
      }],
    })).rejects.toThrow(/GLTF|companion/i);
  });

  it('rolls back a move when the registry write fails', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'roll.png', { name: 'Roll', folder: 'Project Content/Textures' });
    __testFailNextWriteRegistry();
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Roll',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'Roll',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toThrow(/registry write failed/i);
    await fs.access(path.join(dir, ...asset.path.split('/')));
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).path).toBe(asset.path);
    expect(await readLineProducerLastApply()).toBeNull();
  });

  it('keeps the previous Undo Last Apply when a later batch fails', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'keep-a.png', { name: 'Keep A', folder: 'Project Content/Textures' });
    const second = await importTextureBuffer(PNG, 'keep-b.png', { name: 'Keep B', folder: 'Project Content/Textures' });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: first.asset.id,
        expectedName: 'Keep A',
        expectedFolder: first.asset.folder,
        expectedPath: first.asset.path,
        proposedName: 'T_Keep_A',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    });
    const kept = await readLineProducerLastApply();
    __testFailNextWriteRegistry();
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: second.asset.id,
        expectedName: 'Keep B',
        expectedFolder: second.asset.folder,
        expectedPath: second.asset.path,
        proposedName: 'T_Keep_B',
        proposedFolder: 'Project Content/Textures/Other',
      }],
    })).rejects.toThrow(/registry write failed/i);
    expect((await readLineProducerLastApply()).operationId).toBe(kept.operationId);
    expect((await readRegistry()).assets.find((asset) => asset.id === first.asset.id).name).toBe('T_Keep_A');
    expect((await readRegistry()).assets.find((asset) => asset.id === second.asset.id).path).toBe(second.asset.path);
    await fs.access(path.join(dir, ...second.asset.path.split('/')));
  });

  it('refuses a mismatched project and leaves the source file in place', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'iso.png', { name: 'Iso', folder: 'Project Content/Textures' });
    await expect(applyLineProducerChanges({
      projectId: 'some-other-project',
      changes: [{
        id: asset.id,
        expectedName: 'Iso',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'T_Iso',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toMatchObject({ code: 'PROJECT_MISMATCH' });
    await fs.access(path.join(dir, ...asset.path.split('/')));
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).path).toBe(asset.path);
  });

  it('recovers a combined batch interrupted after the first file move', async () => {
    await freshRoot();
    const first = await importTextureBuffer(PNG, 'mid-a.png', { name: 'Mid A', folder: 'Project Content/Textures' });
    const second = await importTextureBuffer(PNG, 'mid-b.png', { name: 'Mid B', folder: 'Project Content/Textures' });
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures', 'Props'), { recursive: true });
    const destA = `Project Content/Textures/Props/${path.basename(first.asset.path)}`;
    const destB = `Project Content/Textures/Props/${path.basename(second.asset.path)}`;
    await fs.rename(
      path.join(dir, ...first.asset.path.split('/')),
      path.join(dir, ...destA.split('/')),
    );
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_mid_combined',
      state: 'pending',
      undo: false,
      createdFolders: ['Project Content/Textures/Props'],
      fileMoves: [{ fromPath: first.asset.path, toPath: destA }],
      changes: [
        {
          id: first.asset.id,
          beforeName: 'Mid A',
          afterName: 'T_Mid_A',
          beforeFolder: first.asset.folder,
          afterFolder: 'Project Content/Textures/Props',
          beforePath: first.asset.path,
          afterPath: destA,
        },
        {
          id: second.asset.id,
          beforeName: 'Mid B',
          afterName: 'T_Mid_B',
          beforeFolder: second.asset.folder,
          afterFolder: 'Project Content/Textures/Props',
          beforePath: second.asset.path,
          afterPath: destB,
        },
      ],
    });
    await recoverPendingLineProducerOps();
    await fs.access(path.join(dir, ...first.asset.path.split('/')));
    await fs.access(path.join(dir, ...second.asset.path.split('/')));
    await expect(fs.access(path.join(dir, ...destA.split('/')))).rejects.toThrow();
    expect((await readRegistry()).assets.find((asset) => asset.id === first.asset.id).path).toBe(first.asset.path);
    expect((await readRegistry()).assets.find((asset) => asset.id === second.asset.id).path).toBe(second.asset.path);
  });

  it('rolls back an interrupted undo and keeps the applied move', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'undo-int.png', { name: 'UndoInt', folder: 'Project Content/Textures' });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'UndoInt',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'T_UndoInt',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    });
    const moved = (await readRegistry()).assets.find((item) => item.id === asset.id);
    await fs.rename(
      path.join(dir, ...moved.path.split('/')),
      path.join(dir, ...asset.path.split('/')),
    );
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_undo_interrupt',
      state: 'pending',
      undo: true,
      createdFolders: [],
      fileMoves: [{ fromPath: moved.path, toPath: asset.path }],
      changes: [{
        id: asset.id,
        beforeName: 'T_UndoInt',
        afterName: 'UndoInt',
        beforeFolder: moved.folder,
        afterFolder: asset.folder,
        beforePath: moved.path,
        afterPath: asset.path,
      }],
    });
    await recoverPendingLineProducerOps();
    await fs.access(path.join(dir, ...moved.path.split('/')));
    await expect(fs.access(path.join(dir, ...asset.path.split('/')))).rejects.toThrow();
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).path).toBe(moved.path);
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).name).toBe('T_UndoInt');
    expect((await readLineProducerLastApply()).changes[0].afterName).toBe('T_UndoInt');
  });

  it('recovers an interrupted move and leaves a newer unrelated file alone', async () => {
    await freshRoot();
    const moving = await importTextureBuffer(PNG, 'move.png', { name: 'Move', folder: 'Project Content/Textures' });
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures', 'Props'), { recursive: true });
    const destRel = `Project Content/Textures/Props/${path.basename(moving.asset.path)}`;
    await fs.rename(
      path.join(dir, ...moving.asset.path.split('/')),
      path.join(dir, ...destRel.split('/')),
    );
    const unrelated = path.join(dir, 'Project Content', 'Textures', 'keep.txt');
    await fs.writeFile(unrelated, 'keep');
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_move_interrupt',
      state: 'pending',
      undo: false,
      createdFolders: ['Project Content/Textures/Props'],
      fileMoves: [{ fromPath: moving.asset.path, toPath: destRel }],
      changes: [{
        id: moving.asset.id,
        beforeName: 'Move',
        afterName: 'Move',
        beforeFolder: moving.asset.folder,
        afterFolder: 'Project Content/Textures/Props',
        beforePath: moving.asset.path,
        afterPath: destRel,
      }],
    });
    await recoverPendingLineProducerOps();
    await fs.access(path.join(dir, ...moving.asset.path.split('/')));
    await expect(fs.access(path.join(dir, ...destRel.split('/')))).rejects.toThrow();
    expect(await fs.readFile(unrelated, 'utf8')).toBe('keep');
    expect((await readRegistry()).assets.find((asset) => asset.id === moving.asset.id).path).toBe(moving.asset.path);
  });

  it('keeps a completed move when the journal is still pending after the registry write', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'kept.png', { name: 'Kept', folder: 'Project Content/Textures' });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Kept',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'Kept',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    });
    const moved = (await readRegistry()).assets.find((item) => item.id === asset.id);
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_kept',
      state: 'pending',
      undo: false,
      createdFolders: ['Project Content/Textures/Props'],
      fileMoves: [{ fromPath: asset.path, toPath: moved.path }],
      changes: [{
        id: asset.id,
        beforeName: 'Kept',
        afterName: 'Kept',
        beforeFolder: asset.folder,
        afterFolder: moved.folder,
        beforePath: asset.path,
        afterPath: moved.path,
      }],
    });
    await recoverPendingLineProducerOps();
    await fs.access(path.join(dir, ...moved.path.split('/')));
    await expect(fs.access(path.join(dir, ...asset.path.split('/')))).rejects.toThrow();
    expect((await readRegistry()).assets.find((item) => item.id === asset.id).path).toBe(moved.path);
    expect((await readLineProducerLastApply()).operationId).toBe('lp_kept');
  });

  it('recovers with both journals present without reversing a completed Line Producer apply', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'both.png', { name: 'Both', folder: 'Project Content/Textures' });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Both',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'T_Both',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    });
    const moved = (await readRegistry()).assets.find((item) => item.id === asset.id);
    await fs.writeFile(path.join(dir, '.bb-folder-op.json'), JSON.stringify({
      schemaVersion: 1,
      phase: 'committed',
      moves: [],
      createdDirs: [],
      trashed: null,
    }));
    await recoverPendingFolderOps();
    await recoverPendingLineProducerOps();
    const after = (await readRegistry()).assets.find((item) => item.id === asset.id);
    expect(after.path).toBe(moved.path);
    expect(after.name).toBe('T_Both');
    await fs.access(path.join(dir, ...moved.path.split('/')));
  });

  it('undoes a combined batch after reopen and keeps unrelated files', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'undo.png', {
      name: 'Undo',
      folder: 'Project Content/Textures',
      extraMeta: { provider: 'Meshy', meshyTaskId: 'task-9' },
    });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Undo',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'T_Undo',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    });
    const moved = (await readRegistry()).assets.find((item) => item.id === asset.id);
    const extra = path.join(dir, ...moved.folder.split('/'), 'notes.txt');
    await fs.writeFile(extra, 'keep-me');
    const root = dir;
    __testResetAssetRoots();
    __testSetAssetRoots(root);
    await undoLineProducerChanges({ projectId: projectId() });
    const restored = (await readRegistry()).assets.find((item) => item.id === asset.id);
    expect(restored.name).toBe('Undo');
    expect(restored.path).toBe(asset.path);
    expect(restored.folder).toBe(asset.folder);
    expect(restored.meta.meshyTaskId).toBe('task-9');
    await fs.access(path.join(dir, ...asset.path.split('/')));
    expect(await fs.readFile(extra, 'utf8')).toBe('keep-me');
    await fs.access(path.join(dir, 'Project Content', 'Textures', 'Props'));
  });

  it('keeps material and nested prefab references after move and undo', async () => {
    await freshRoot();
    const texture = await importTextureBuffer(PNG, 'oak.png', { name: 'Oak', folder: 'Project Content/Textures' });
    const mesh = await importMeshBuffer(Buffer.from('glb'), {
      originalName: 'crate.glb',
      name: 'Crate Mesh',
      folder: 'Project Content/Meshes',
    });
    const material = await createMaterialAssetFromDefinition({
      name: 'Oak Mat',
      folder: 'Project Content/Materials',
      baseColorMapId: texture.asset.id,
    });
    const child = await createPrefabAsset({
      name: 'Child',
      folder: 'Project Content/Prefabs',
    });
    const parent = await createPrefabAsset({
      name: 'Parent',
      folder: 'Project Content/Prefabs',
      parentId: child.asset.id,
    });
    const beforeIndex = createDependencyIndex(await scanAssetReferences({
      registry: await readRegistry(),
      assetsDir: dir,
    }));
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [
        {
          id: texture.asset.id,
          expectedName: 'Oak',
          expectedFolder: texture.asset.folder,
          expectedPath: texture.asset.path,
          proposedName: 'T_Oak',
          proposedFolder: 'Project Content/Textures/Wood',
        },
        {
          id: mesh.asset.id,
          expectedName: 'Crate Mesh',
          expectedFolder: mesh.asset.folder,
          expectedPath: mesh.asset.path,
          proposedName: 'SM_Crate',
          proposedFolder: 'Project Content/Meshes/Wood',
        },
        {
          id: material.asset.id,
          expectedName: 'Oak Mat',
          expectedFolder: material.asset.folder,
          expectedPath: material.asset.path,
          proposedName: 'M_Oak',
          proposedFolder: 'Project Content/Materials/Wood',
        },
        {
          id: parent.asset.id,
          expectedName: 'Parent',
          expectedFolder: parent.asset.folder,
          expectedPath: parent.asset.path,
          proposedName: 'PF_Parent',
          proposedFolder: 'Project Content/Prefabs/Wood',
        },
      ],
    });
    const afterMove = createDependencyIndex(await scanAssetReferences({
      registry: await readRegistry(),
      assetsDir: dir,
    }));
    expect(afterMove.referencersOf(texture.asset.id).map((item) => item.id)).toContain(material.asset.id);
    expect(beforeIndex.referencersOf(texture.asset.id).map((item) => item.id).sort())
      .toEqual(afterMove.referencersOf(texture.asset.id).map((item) => item.id).sort());
    await undoLineProducerChanges({ projectId: projectId() });
    const afterUndo = createDependencyIndex(await scanAssetReferences({
      registry: await readRegistry(),
      assetsDir: dir,
    }));
    expect(afterUndo.referencersOf(texture.asset.id).map((item) => item.id)).toContain(material.asset.id);
    const parentDef = JSON.parse(await fs.readFile(
      path.join(dir, ...(await readRegistry()).assets.find((asset) => asset.id === parent.asset.id).path.split('/')),
      'utf8',
    ));
    expect(parentDef.parentId).toBe(child.asset.id);
  });

  it('keeps metadata, originals, previews, instance parents, and file bytes through apply and undo', async () => {
    await freshRoot();
    const mesh = await importMeshBuffer(Buffer.from('glb'), {
      originalName: 'crate.glb',
      name: 'Crate Mesh',
      folder: 'Project Content/Meshes',
    });
    const parent = await createMaterialAssetFromDefinition({ name: 'Base', folder: 'Project Content/Materials' });
    const child = await createMaterialAssetFromDefinition({ name: 'Child', folder: 'Project Content/Materials' });
    const childFile = path.join(dir, ...child.asset.path.split('/'));
    const childDef = JSON.parse(await fs.readFile(childFile, 'utf8'));
    await fs.writeFile(childFile, JSON.stringify({ ...childDef, parentId: parent.asset.id }));

    const originalRel = `Project Content/Meshes/originals/${mesh.asset.id}.fbx`;
    const previewRel = `previews/${mesh.asset.id}_mesh.png`;
    await fs.mkdir(path.join(dir, 'Project Content', 'Meshes', 'originals'), { recursive: true });
    await fs.mkdir(path.join(dir, 'previews'), { recursive: true });
    await fs.writeFile(path.join(dir, ...originalRel.split('/')), 'fbx-source');
    await fs.writeFile(path.join(dir, ...previewRel.split('/')), PNG);
    const meta = {
      sourceOriginalPath: originalRel,
      previewPath: previewRel,
      provider: 'Meshy',
      meshyTaskId: 'task-1',
      originalGenerationPrompt: 'wooden crate',
    };
    const seeded = await readRegistry();
    const seededMesh = seeded.assets.find((asset) => asset.id === mesh.asset.id);
    seededMesh.meta = { ...seededMesh.meta, ...meta };
    seededMesh.tags = ['prop'];
    await fs.writeFile(path.join(dir, 'registry.json'), JSON.stringify(seeded));

    const before = (await readRegistry()).assets;
    const changes = [mesh.asset, child.asset].map((asset) => ({
      id: asset.id,
      expectedName: asset.name,
      expectedFolder: asset.folder,
      expectedPath: asset.path,
      proposedName: `X_${asset.name}`,
      proposedFolder: `${asset.folder}/Sorted`,
    }));
    // Everything except the four fields an apply is allowed to change.
    const changeable = new Set(['name', 'folder', 'path', 'updatedAt']);
    const stable = (assets) => assets.map((asset) => Object.fromEntries(
      Object.entries(asset).filter(([key]) => !changeable.has(key)),
    ));
    const checkSidecars = async () => {
      expect(await fs.readFile(path.join(dir, ...originalRel.split('/')), 'utf8')).toBe('fbx-source');
      expect((await fs.readFile(path.join(dir, ...previewRel.split('/')))).equals(PNG)).toBe(true);
    };

    await applyLineProducerChanges({ projectId: projectId(), changes });
    const applied = (await readRegistry()).assets;
    expect(stable(applied)).toEqual(stable(before));
    const movedChild = applied.find((asset) => asset.id === child.asset.id);
    const movedDef = JSON.parse(await fs.readFile(path.join(dir, ...movedChild.path.split('/')), 'utf8'));
    expect(movedDef.parentId).toBe(parent.asset.id);
    const movedMesh = applied.find((asset) => asset.id === mesh.asset.id);
    expect(await fs.readFile(path.join(dir, ...movedMesh.path.split('/')), 'utf8')).toBe('glb');
    await checkSidecars();

    await undoLineProducerChanges({ projectId: projectId() });
    const undone = (await readRegistry()).assets;
    expect(stable(undone)).toEqual(stable(before));
    expect(undone.map((asset) => asset.path)).toEqual(before.map((asset) => asset.path));
    await checkSidecars();
  });

  it('moves an asset back into a built-in type folder', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'back.png', {
      name: 'Back',
      folder: 'Project Content/Textures/Props',
    });
    await applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Back',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'Back',
        proposedFolder: 'Project Content/Textures',
      }],
    });
    const moved = (await readRegistry()).assets.find((item) => item.id === asset.id);
    expect(moved.folder).toBe('Project Content/Textures');
    await fs.access(path.join(dir, ...moved.path.split('/')));
  });

  it('refuses to move a file that a second asset also uses', async () => {
    await freshRoot();
    const { asset } = await importTextureBuffer(PNG, 'shared.png', {
      name: 'Shared',
      folder: 'Project Content/Textures',
    });
    const registry = JSON.parse(await fs.readFile(path.join(dir, 'registry.json'), 'utf8'));
    registry.assets.push({ ...asset, id: 'tex_twin', name: 'Twin' });
    await fs.writeFile(path.join(dir, 'registry.json'), JSON.stringify(registry));
    await expect(applyLineProducerChanges({
      projectId: projectId(),
      changes: [{
        id: asset.id,
        expectedName: 'Shared',
        expectedFolder: asset.folder,
        expectedPath: asset.path,
        proposedName: 'Shared',
        proposedFolder: 'Project Content/Textures/Props',
      }],
    })).rejects.toThrow(/same file/i);
    await fs.access(path.join(dir, ...asset.path.split('/')));
  });
});
