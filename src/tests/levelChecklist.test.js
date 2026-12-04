import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { World } from '../core/World.js';
import { createChecklistItem } from '../core/checklistItems.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import {
  moveLevelChecklist,
  readLevelChecklist,
  removeLevelChecklist,
  sidecarPathForLevel,
  writeLevelChecklist,
} from '../../vite-plugins/levelChecklistFile.js';
import {
  copyLevelChecklist,
  fetchLevelChecklist,
  forgetLevelChecklist,
  getLevelChecklistSync,
  resetLevelChecklistCacheForTests,
  setLevelChecklist,
} from '../editor/checklists/levelChecklistApi.js';

describe('level checklist follows rename and delete on disk', () => {
  let dir;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-level-checklist-move-'));
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('moves the sidecar with the level on rename', async () => {
    const from = path.join(dir, 'old.json');
    const to = path.join(dir, 'new.json');
    await writeLevelChecklist(sidecarPathForLevel(from), [createChecklistItem({ id: 't1', text: 'kept' })]);
    await moveLevelChecklist(from, to);
    expect(await readLevelChecklist(sidecarPathForLevel(to))).toEqual([
      { id: 't1', text: 'kept', done: false },
    ]);
    await expect(fs.access(sidecarPathForLevel(from))).rejects.toThrow();
  });

  it('rename without a sidecar is a no-op', async () => {
    await expect(moveLevelChecklist(path.join(dir, 'a.json'), path.join(dir, 'b.json')))
      .resolves.toBeUndefined();
  });

  it('removes the sidecar with the level on delete', async () => {
    const level = path.join(dir, 'gone.json');
    await writeLevelChecklist(sidecarPathForLevel(level), [createChecklistItem({ id: 't1', text: 'x' })]);
    await removeLevelChecklist(level);
    await expect(fs.access(sidecarPathForLevel(level))).rejects.toThrow();
  });
});

describe('level checklist sidecar files', () => {
  let dir;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-level-checklist-'));
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('puts the sidecar next to the level with a non-.json extension', () => {
    expect(sidecarPathForLevel(path.join('Levels', 'subractive.json')))
      .toBe(path.join('Levels', 'subractive.checklist'));
    expect(sidecarPathForLevel(path.join('Levels', 'tutorials', 'a.json')))
      .toBe(path.join('Levels', 'tutorials', 'a.checklist'));
    expect(sidecarPathForLevel('x.checklist').endsWith('.json')).toBe(false);
  });

  it('round-trips tasks and drops malformed entries', async () => {
    const file = path.join(dir, 'room.checklist');
    await writeLevelChecklist(file, [
      createChecklistItem({ id: 't1', text: 'Place spawn', done: true }),
      { id: 't2', text: 'Add fog', done: false },
      { text: 'no id' },
      null,
    ]);
    const onDisk = JSON.parse(await fs.readFile(file, 'utf8'));
    expect(onDisk).toEqual({
      schemaVersion: 1,
      items: [
        { id: 't1', text: 'Place spawn', done: true },
        { id: 't2', text: 'Add fog', done: false },
      ],
    });
    expect(await readLevelChecklist(file)).toEqual(onDisk.items);
  });

  it('reads a missing sidecar as an empty list', async () => {
    expect(await readLevelChecklist(path.join(dir, 'none.checklist'))).toEqual([]);
  });

  it('deletes the sidecar when the list becomes empty', async () => {
    const file = path.join(dir, 'room.checklist');
    await writeLevelChecklist(file, [createChecklistItem({ id: 't1', text: 'x' })]);
    await writeLevelChecklist(file, []);
    await expect(fs.access(file)).rejects.toThrow();
  });
});

describe('level checklist client cache', () => {
  afterEach(() => {
    resetLevelChecklistCacheForTests();
    vi.unstubAllGlobals();
  });

  it('keeps each level\'s tasks separate', () => {
    setLevelChecklist('a.json', [createChecklistItem({ id: 'a1', text: 'only in A' })]);
    expect(getLevelChecklistSync('a.json').map((i) => i.text)).toEqual(['only in A']);
    expect(getLevelChecklistSync('b.json')).toEqual([]);
  });

  it('uses the session copy instead of re-reading the file', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('should not fetch')));
    vi.stubGlobal('fetch', fetchSpy);
    setLevelChecklist('a.json', [createChecklistItem({ id: 'a1', text: 'typed' })]);
    const items = await fetchLevelChecklist('a.json');
    expect(items.map((i) => i.text)).toEqual(['typed']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects when the API cannot be read, so editing can be blocked', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 500 })));
    await expect(fetchLevelChecklist('broken.json')).rejects.toThrow('HTTP 500');
    expect(getLevelChecklistSync('broken.json')).toEqual([]);
  });
});

describe('level checklist Save As and forget', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, items: [] }) })));
  });
  afterEach(() => {
    resetLevelChecklistCacheForTests();
    vi.unstubAllGlobals();
  });

  it('Save As copies the tasks to the new level and leaves the source alone', async () => {
    setLevelChecklist('room.json', [createChecklistItem({ id: 't1', text: 'carry me' })]);
    await copyLevelChecklist('room.json', 'room-copy.json');
    expect(getLevelChecklistSync('room-copy.json').map((i) => i.text)).toEqual(['carry me']);
    expect(getLevelChecklistSync('room.json').map((i) => i.text)).toEqual(['carry me']);
  });

  it('Save under the same name does nothing', async () => {
    setLevelChecklist('same.json', [createChecklistItem({ id: 't1', text: 'stay' })]);
    await copyLevelChecklist('same.json', 'same.json');
    expect(getLevelChecklistSync('same.json').map((i) => i.text)).toEqual(['stay']);
  });

  it('forgetting a renamed or deleted level drops its session copy', () => {
    setLevelChecklist('old-name.json', [createChecklistItem({ id: 't1', text: 'stale' })]);
    forgetLevelChecklist('old-name.json');
    expect(getLevelChecklistSync('old-name.json')).toEqual([]);
  });
});

describe('level JSON is unchanged by level checklists', () => {
  it('does not write a checklist field into level data', () => {
    const world = new World({ name: 'Plain', schemaVersion: 2 });
    expect(serializeLevel(world).checklist).toBeUndefined();
  });
});
