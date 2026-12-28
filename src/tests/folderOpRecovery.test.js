/**
 * Content Browser folder operations: the journal must describe a move before it
 * happens, and must survive until every file is back where the registry says.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testFailNextWriteRegistry,
  __testResetAssetRoots,
  __testSetAssetRoots,
  applyFolderOpWithDisk,
  readRegistry,
  recoverPendingFolderOps,
} from '../../vite-plugins/assetRegistryCore.js';
import { LINE_PRODUCER_APPLY_JOURNAL } from '../../vite-plugins/lineProducerApplyJournal.js';

const SOURCE = 'Project Content/Textures/Props/tex_a.png';
const MOVED = 'Project Content/Textures/Crates/tex_a.png';
const JOURNAL = '.bb-folder-op.json';

let dir = null;
const abs = (rel) => path.join(dir, ...rel.split('/'));
const present = (rel) => fs.access(abs(rel)).then(() => true, () => false);
const rename = { type: 'rename', path: 'Project Content/Textures/Props', name: 'Crates' };

async function freshRoot() {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-folderop-'));
  __testSetAssetRoots(dir);
  await fs.mkdir(path.dirname(abs(SOURCE)), { recursive: true });
  await fs.writeFile(abs(SOURCE), 'pixels');
  await fs.writeFile(abs('registry.json'), JSON.stringify({
    schemaVersion: 1,
    folders: ['Project Content/Textures', 'Project Content/Textures/Props'],
    folderMeta: {},
    assets: [{
      id: 'tex_a',
      kind: 'texture',
      name: 'A',
      folder: 'Project Content/Textures/Props',
      path: SOURCE,
    }],
  }));
}

/** Fail renames that `shouldFail` matches; everything else behaves normally. */
function failRenames(shouldFail) {
  const real = fs.rename.bind(fs);
  return vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
    if (shouldFail(path.resolve(String(from)), path.resolve(String(to)))) {
      throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    }
    return real(from, to);
  });
}

afterEach(async () => {
  vi.restoreAllMocks();
  __testResetAssetRoots();
  if (dir) await fs.rm(dir, { recursive: true, force: true });
  dir = null;
});

describe('folder operation recovery', () => {
  it('records a move in the journal before renaming anything', async () => {
    await freshRoot();
    const real = fs.rename.bind(fs);
    const recorded = [];
    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (!String(from).endsWith('.tmp') && path.basename(String(from)) === 'Props') {
        const journal = JSON.parse(await fs.readFile(abs(JOURNAL), 'utf8'));
        recorded.push(journal.moves.some((move) => path.resolve(move.toAbs) === path.resolve(String(to))));
      }
      return real(from, to);
    });
    await applyFolderOpWithDisk(rename);
    expect(recorded).toEqual([true]);
  });

  it('keeps the journal when a rollback cannot move the folder back, then finishes later', async () => {
    await freshRoot();
    const spy = failRenames((from) => path.basename(from) === 'Crates');
    __testFailNextWriteRegistry();
    await expect(applyFolderOpWithDisk(rename)).rejects.toThrow();
    expect(await present(JOURNAL)).toBe(true);
    expect(await present(MOVED)).toBe(true);

    spy.mockRestore();
    await recoverPendingFolderOps();
    expect(await present(SOURCE)).toBe(true);
    expect(await present(JOURNAL)).toBe(false);
  });

  it('does not drop the journal when the original folder has new content', async () => {
    await freshRoot();
    await fs.rename(path.dirname(abs(SOURCE)), path.dirname(abs(MOVED)));
    await fs.mkdir(path.dirname(abs(SOURCE)), { recursive: true });
    await fs.writeFile(path.join(path.dirname(abs(SOURCE)), 'newer.txt'), 'newer');
    await fs.writeFile(abs(JOURNAL), JSON.stringify({
      schemaVersion: 1,
      phase: 'pending',
      moves: [{ fromAbs: path.dirname(abs(SOURCE)), toAbs: path.dirname(abs(MOVED)) }],
      createdDirs: [],
      trashed: null,
    }));
    await expect(recoverPendingFolderOps()).rejects.toThrow(/could not finish/i);
    expect(await present(JOURNAL)).toBe(true);
    expect(await present(MOVED)).toBe(true);
  });

  it('never touches files outside its own project', async () => {
    await freshRoot();
    const elsewhere = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-folderop-other-'));
    await fs.writeFile(path.join(elsewhere, 'keep.txt'), 'keep');
    await fs.writeFile(abs(JOURNAL), JSON.stringify({
      schemaVersion: 1,
      phase: 'committed',
      moves: [],
      createdDirs: [],
      trashed: { fromAbs: path.join(elsewhere, 'gone'), toAbs: elsewhere },
    }));
    await recoverPendingFolderOps();
    expect(await fs.readFile(path.join(elsewhere, 'keep.txt'), 'utf8')).toBe('keep');
    expect(await present(JOURNAL)).toBe(false);
    expect(await present('.bb-folder-op.foreign.json')).toBe(true);
    await fs.rm(elsewhere, { recursive: true, force: true });
  });

  it('rolls back an interrupted rename of an empty folder', async () => {
    await freshRoot();
    const registry = JSON.parse(await fs.readFile(abs('registry.json'), 'utf8'));
    registry.folders.push('Project Content/Textures/Empty');
    await fs.writeFile(abs('registry.json'), JSON.stringify(registry));
    await fs.mkdir(abs('Project Content/Textures/Renamed'), { recursive: true });
    await fs.writeFile(abs(JOURNAL), JSON.stringify({
      schemaVersion: 1,
      phase: 'pending',
      moves: [{
        fromAbs: abs('Project Content/Textures/Empty'),
        toAbs: abs('Project Content/Textures/Renamed'),
      }],
      createdDirs: [],
      trashed: null,
    }));
    await recoverPendingFolderOps();
    expect(await present('Project Content/Textures/Empty')).toBe(true);
    expect(await present('Project Content/Textures/Renamed')).toBe(false);
  });

  it('does not let a disk sync turn an interrupted delete into a permanent one', async () => {
    await freshRoot();
    // A folder holding only files the registry does not know about.
    const registry = JSON.parse(await fs.readFile(abs('registry.json'), 'utf8'));
    registry.folders.push('Project Content/Textures/Loose');
    await fs.writeFile(abs('registry.json'), JSON.stringify(registry));
    const folder = abs('Project Content/Textures/Loose');
    await fs.mkdir(folder);
    await fs.writeFile(path.join(folder, 'notes.txt'), 'mine');
    const trash = abs('.bb-folder-op-trash-test');
    await fs.writeFile(abs(JOURNAL), JSON.stringify({
      schemaVersion: 1,
      phase: 'pending',
      moves: [],
      createdDirs: [],
      trashed: { fromAbs: folder, toAbs: trash },
    }));
    await fs.rename(folder, trash);
    // Find References syncs with disk and does not recover first.
    await readRegistry({ syncDisk: true });
    await recoverPendingFolderOps();
    expect(await present('Project Content/Textures/Loose/notes.txt')).toBe(true);
  });

  it('does not sync the registry while a Line Producer move is unfinished', async () => {
    await freshRoot();
    await fs.mkdir(path.dirname(abs(MOVED)), { recursive: true });
    await fs.rename(abs(SOURCE), abs(MOVED));
    await fs.writeFile(abs(LINE_PRODUCER_APPLY_JOURNAL), JSON.stringify({ state: 'pending' }));
    const before = await fs.readFile(abs('registry.json'), 'utf8');
    await readRegistry({ syncDisk: true });
    expect(await fs.readFile(abs('registry.json'), 'utf8')).toBe(before);
  });
});
