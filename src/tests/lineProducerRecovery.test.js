import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  getActiveAssetsDir,
  importTextureBuffer,
  readRegistry,
  renameAssetDisplayName,
} from '../../vite-plugins/assetFileApi.js';
import {
  applyLineProducerChanges,
  recoverPendingLineProducerOps,
  undoLineProducerChanges,
} from '../../vite-plugins/lineProducerApplyApi.js';
import {
  LINE_PRODUCER_APPLY_JOURNAL,
  readLineProducerLastApply,
  writeLineProducerApplyJournal,
} from '../../vite-plugins/lineProducerApplyJournal.js';
import { getActiveProject } from '../../vite-plugins/projectWorkspace.js';

const FOREIGN = LINE_PRODUCER_APPLY_JOURNAL.replace('.json', '.foreign.json');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const SOURCE = 'Project Content/Textures';
const DEST = 'Project Content/Textures/Props';

let dir = null;

async function freshRoot() {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-recover-'));
  __testSetAssetRoots(dir);
  await fs.mkdir(path.join(dir, ...SOURCE.split('/')), { recursive: true });
  await fs.writeFile(
    path.join(dir, 'registry.json'),
    `${JSON.stringify({ schemaVersion: 1, folders: [SOURCE], folderMeta: {}, assets: [] })}\n`,
  );
}

afterEach(async () => {
  vi.restoreAllMocks();
  __testResetAssetRoots();
  if (dir) await fs.rm(dir, { recursive: true, force: true });
  dir = null;
});

const abs = (rel) => path.join(dir, ...rel.split('/'));
const exists = (rel) => fs.access(abs(rel)).then(() => true, () => false);
const projectId = () => getActiveProject().id;
const live = async (id) => (await readRegistry()).assets.find((asset) => asset.id === id);
const journalExists = () => exists(LINE_PRODUCER_APPLY_JOURNAL);

async function texture(name) {
  const { asset } = await importTextureBuffer(PNG, `${name}.png`, { name, folder: SOURCE });
  return { ...asset, dest: `${DEST}/${path.basename(asset.path)}` };
}

const moveRequest = (asset) => ({
  id: asset.id,
  expectedName: asset.name,
  expectedFolder: asset.folder,
  expectedPath: asset.path,
  proposedName: `T_${asset.name}`,
  proposedFolder: DEST,
});

const changeRecord = (asset) => ({
  id: asset.id,
  beforeName: asset.name,
  afterName: `T_${asset.name}`,
  beforeFolder: asset.folder,
  afterFolder: DEST,
  beforePath: asset.path,
  afterPath: asset.dest,
});

/** Every registry entry must point at a file that exists. */
async function expectRegistryMatchesDisk() {
  for (const asset of (await readRegistry()).assets) {
    if (asset.kind !== 'texture') continue;
    expect(await exists(asset.path), `${asset.name} -> ${asset.path}`).toBe(true);
  }
}

/** Fail every attempt to replace registry.json once `allowed` writes have gone through. */
function failRegistryWritesAfter(allowed) {
  const real = fs.rename.bind(fs);
  let seen = 0;
  vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
    if (path.basename(String(to)) === 'registry.json' && String(from).endsWith('.tmp')) {
      seen += 1;
      if (seen > allowed) throw new Error('Registry write failed');
    }
    return real(from, to);
  });
}

describe('Line Producer interrupted operations', () => {
  it('restores a file moved before the journal recorded the move', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await fs.mkdir(abs(DEST), { recursive: true });
    await fs.rename(abs(asset.path), abs(asset.dest));
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_unrecorded',
      state: 'pending',
      undo: false,
      createdFolders: [],
      fileMoves: [],
      changes: [changeRecord(asset)],
    });
    await recoverPendingLineProducerOps();
    expect(await exists(asset.path)).toBe(true);
    await expectRegistryMatchesDisk();
  });

  it('never rolls back a committed apply, even after a later rename', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_committed',
      state: 'committed',
      undo: false,
      createdFolders: [DEST],
      fileMoves: [{ fromPath: asset.path, toPath: asset.dest }],
      changes: [changeRecord(asset)],
    });
    await renameAssetDisplayName(asset.id, 'Hand Named');
    await recoverPendingLineProducerOps();
    expect(await live(asset.id)).toMatchObject({ name: 'Hand Named', path: asset.dest });
    await expectRegistryMatchesDisk();
    expect(await journalExists()).toBe(false);
  });

  it('keeps disk and registry consistent when the undo registry write fails', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    // A destination that already existed is not removed by undo, so a late failure can move files back.
    await fs.mkdir(abs(DEST), { recursive: true });
    await fs.writeFile(abs(`${DEST}/keep.txt`), 'keep');
    await applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
    failRegistryWritesAfter(1);
    await undoLineProducerChanges({ projectId: projectId() }).catch(() => {});
    vi.restoreAllMocks();
    await recoverPendingLineProducerOps();
    await expectRegistryMatchesDisk();
  });

  it('keeps the previous undo record and every file when an undo fails', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
    failRegistryWritesAfter(0);
    await expect(undoLineProducerChanges({ projectId: projectId() })).rejects.toThrow();
    vi.restoreAllMocks();
    await expectRegistryMatchesDisk();
    expect((await readLineProducerLastApply()).changes[0].id).toBe(asset.id);
    await undoLineProducerChanges({ projectId: projectId() });
    expect((await live(asset.id)).path).toBe(asset.path);
    expect(await exists(DEST)).toBe(false);
  });

  it('keeps the journal when a rollback cannot move a file back, then finishes later', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    const real = fs.rename.bind(fs);
    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (path.basename(String(to)) === 'registry.json' && String(from).endsWith('.tmp')) {
        throw new Error('Registry write failed');
      }
      if (String(from) === abs(asset.dest)) throw Object.assign(new Error('locked'), { code: 'EBUSY' });
      return real(from, to);
    });
    await expect(applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] }))
      .rejects.toThrow(/registry write failed/i);
    expect(await journalExists()).toBe(true);
    vi.restoreAllMocks();
    await recoverPendingLineProducerOps();
    expect(await exists(asset.path)).toBe(true);
    await expectRegistryMatchesDisk();
    expect(await journalExists()).toBe(false);
  });

  it('does not overwrite a file that appeared at the original path', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await fs.mkdir(abs(DEST), { recursive: true });
    await fs.rename(abs(asset.path), abs(asset.dest));
    await fs.writeFile(abs(asset.path), 'newer user file');
    await writeLineProducerApplyJournal({
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_occupied',
      state: 'pending',
      undo: false,
      createdFolders: [DEST],
      fileMoves: [{ fromPath: asset.path, toPath: asset.dest }],
      changes: [changeRecord(asset)],
    });
    await expect(recoverPendingLineProducerOps()).rejects.toThrow(/both/i);
    expect(await fs.readFile(abs(asset.path), 'utf8')).toBe('newer user file');
    expect(await exists(asset.dest)).toBe(true);
    expect(await journalExists()).toBe(true);
  });

  it('refuses undo, changing nothing, when a file now occupies the original path', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
    await fs.writeFile(abs(asset.path), 'newer user file');
    await expect(undoLineProducerChanges({ projectId: projectId() })).rejects.toMatchObject({ code: 'BLOCKED' });
    expect(await fs.readFile(abs(asset.path), 'utf8')).toBe('newer user file');
    expect((await live(asset.id)).path).toBe(asset.dest);
    expect(await journalExists()).toBe(false);
    expect(await readLineProducerLastApply()).not.toBeNull();
  });

  it('blocks moving a GLB that references a companion file', async () => {
    await freshRoot();
    const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, images: [{ uri: 'skin.png' }] }).padEnd(96));
    const glb = Buffer.alloc(20 + json.length);
    glb.writeUInt32LE(0x46546c67, 0);
    glb.writeUInt32LE(2, 4);
    glb.writeUInt32LE(glb.length, 8);
    glb.writeUInt32LE(json.length, 12);
    glb.writeUInt32LE(0x4e4f534a, 16);
    json.copy(glb, 20);
    await fs.writeFile(abs(`${SOURCE}/rig.glb`), glb);
    const { inspectGltfMoveSafety } = await import('../../vite-plugins/lineProducerApplyDisk.js');
    expect(await inspectGltfMoveSafety(`${SOURCE}/rig.glb`, abs)).toMatchObject({ ok: false });
  });

  it('gives the same result when recovery runs twice', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    await fs.mkdir(abs(DEST), { recursive: true });
    await fs.rename(abs(asset.path), abs(asset.dest));
    const journal = {
      schemaVersion: 2,
      projectId: projectId(),
      operationId: 'lp_twice',
      state: 'pending',
      undo: false,
      createdFolders: [DEST],
      fileMoves: [{ fromPath: asset.path, toPath: asset.dest }],
      changes: [changeRecord(asset)],
    };
    for (let pass = 0; pass < 2; pass += 1) {
      await writeLineProducerApplyJournal(journal);
      await recoverPendingLineProducerOps();
      expect(await exists(asset.path)).toBe(true);
      expect(await exists(DEST)).toBe(false);
      await expectRegistryMatchesDisk();
    }
  });

  it('keeps writing to the starting project root for the whole apply', async () => {
    await freshRoot();
    const asset = await texture('Crate');
    const started = getActiveAssetsDir();
    const { switchProjectRoots } = await import('../../vite-plugins/assetRegistryCore.js');
    const other = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-other-'));
    try {
      const applying = applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
      const switching = switchProjectRoots(() => __testSetAssetRoots(other));
      await applying;
      await switching;
      expect(await fs.readdir(other)).toEqual([]);
      const written = JSON.parse(await fs.readFile(path.join(started, 'registry.json'), 'utf8'));
      expect(written.assets[0].path).toBe(asset.dest);
    } finally {
      await fs.rm(other, { recursive: true, force: true });
    }
  });
});

describe('a journal left by another project', () => {
  it('is kept aside instead of being overwritten by the next apply', async () => {
    await freshRoot();
    const asset = await texture('Foreign');
    const journal = { schemaVersion: 2, projectId: 'someone-else', state: 'pending', changes: [] };
    await writeLineProducerApplyJournal(journal);
    await applyLineProducerChanges({ projectId: projectId(), changes: [moveRequest(asset)] });
    expect(JSON.parse(await fs.readFile(abs(FOREIGN), 'utf8'))).toEqual(journal);
    expect(await journalExists()).toBe(false);
  });
});
