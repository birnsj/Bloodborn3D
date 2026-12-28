/**
 * Reproduction + regression coverage for asset-management reliability:
 * canvas/timeline display names, canvas Find References, registry/disk
 * consistency, cache leftovers after a move, and dirty-editor guards.
 * All disk work uses isolated temp fixtures — never public/assets.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createCanvas,
  createImageItem,
  createStickyItem,
} from '../core/canvasDoc.js';
import { createClip, createSequence } from '../core/videoSequence.js';
import { addClip } from '../core/videoSequenceEdit.js';
import { DEFINITION_NAME_KINDS } from '../assets/renameAsset.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex } from '../assets/assetDependencies.js';
import {
  __testInternals,
  __testResetAssetRoots,
  __testSetAssetRoots,
  importTextureBuffer,
  readRegistry,
  renameAssetDisplayName,
  __testFailNextWriteRegistry,
} from '../../vite-plugins/assetFileApi.js';

const canvases = await import('../../vite-plugins/canvasAssets.js');
const timelines = await import('../../vite-plugins/timelineAssets.js');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function sampleCanvas(name = 'Mood Board') {
  return createCanvas({
    name,
    items: [createStickyItem({ id: 'n1', text: 'Idea' })],
  });
}

function sequenceWith(assetId, name = 'Cut 1') {
  let seq = createSequence({ name, videoTracks: 1, audioTracks: 1 });
  seq = addClip(seq, seq.tracks[0].id, createClip({
    assetId, startFrame: 0, inFrame: 0, outFrame: 90, sourceFrames: 300,
  }));
  return seq;
}

describe('asset management reliability', () => {
  let dir = null;

  async function freshRoot() {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-asset-rel-'));
    __testSetAssetRoots(dir);
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures'), { recursive: true });
    await fs.mkdir(path.join(dir, 'Project Content', 'Canvases'), { recursive: true });
    await fs.mkdir(path.join(dir, 'Project Content', 'Timelines'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] })}\n`,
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

  describe('canvas and timeline display names', () => {
    it('keeps a canvas display rename after save and reload', async () => {
      await freshRoot();
      const { asset } = await canvases.saveCanvasAsset({ canvas: sampleCanvas('Mood Board') });
      const renamed = await renameAssetDisplayName(asset.id, 'Hero Board');
      expect(renamed.asset.id).toBe(asset.id);
      expect(renamed.asset.path).toBe(asset.path);
      expect(renamed.asset.name).toBe('Hero Board');
      const onDisk = JSON.parse(await fs.readFile(path.join(dir, asset.path), 'utf8'));
      expect(onDisk.name).toBe('Hero Board');
      const loaded = await canvases.readCanvasAsset(asset.id);
      expect(loaded.canvas.name).toBe('Hero Board');
      await canvases.saveCanvasAsset({ id: asset.id, canvas: loaded.canvas });
      const afterSave = await readRegistry();
      expect(afterSave.assets.find((a) => a.id === asset.id).name).toBe('Hero Board');
    });

    it('keeps a timeline display rename after save and reload', async () => {
      await freshRoot();
      const { asset } = await timelines.saveTimelineAsset({ sequence: sequenceWith('vid_a', 'Cut 1') });
      const renamed = await renameAssetDisplayName(asset.id, 'Opening');
      expect(renamed.asset.id).toBe(asset.id);
      expect(renamed.asset.path).toBe(asset.path);
      const onDisk = JSON.parse(await fs.readFile(path.join(dir, asset.path), 'utf8'));
      expect(onDisk.name).toBe('Opening');
      const loaded = await timelines.readTimelineAsset(asset.id);
      expect(loaded.sequence.name).toBe('Opening');
      await timelines.saveTimelineAsset({ id: asset.id, sequence: loaded.sequence });
      const afterSave = await readRegistry();
      expect(afterSave.assets.find((a) => a.id === asset.id).name).toBe('Opening');
    });

    it('marks canvas and timeline as definition-backed display names', () => {
      expect(DEFINITION_NAME_KINDS.has('canvas')).toBe(true);
      expect(DEFINITION_NAME_KINDS.has('timeline')).toBe(true);
    });
  });

  describe('canvas Find References', () => {
    it('reports a canvas textureAssetId in the dependency graph', async () => {
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-canvas-refs-'));
      try {
        const canvas = createCanvas({
          name: 'Board',
          items: [createImageItem({ id: 'img1', textureAssetId: 'tex_ref' })],
        });
        await fs.mkdir(path.join(root, 'Project Content', 'Canvases'), { recursive: true });
        await fs.writeFile(
          path.join(root, 'Project Content', 'Canvases', 'cv_board.json'),
          JSON.stringify(canvas),
        );
        const registry = {
          assets: [
            { id: 'tex_ref', kind: 'texture', name: 'Ref', folder: 'Project Content/Textures', path: 'Project Content/Textures/tex_ref.png' },
            { id: 'cv_board', kind: 'canvas', name: 'Board', folder: 'Project Content/Canvases', path: 'Project Content/Canvases/cv_board.json' },
          ],
        };
        const index = createDependencyIndex(await scanAssetReferences({ registry, assetsDir: root }));
        expect(index.referencersOf('tex_ref').map((r) => r.id)).toContain('cv_board');
      } finally {
        await fs.rm(root, { recursive: true, force: true });
      }
    });
  });

  describe('registry and disk consistency', () => {
    it('rename preserves asset id and physical path', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'keep.png', { name: 'Keep' });
      const beforePath = asset.path;
      const renamed = await renameAssetDisplayName(asset.id, 'Renamed Keep');
      expect(renamed.asset.id).toBe(asset.id);
      expect(renamed.asset.path).toBe(beforePath);
      await fs.access(path.join(dir, ...beforePath.split('/')));
    });

    it('move preserves asset id and physical basename', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'move.png', { name: 'Move Me' });
      const basename = path.basename(asset.path);
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      const res = await __testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: 'Project Content/Textures/Walls',
      });
      const moved = res.assets.find((a) => a.id === asset.id);
      expect(moved.id).toBe(asset.id);
      expect(path.basename(moved.path)).toBe(basename);
      expect(moved.originalName).toBe(asset.originalName);
      await fs.access(path.join(dir, ...moved.path.split('/')));
      await expect(fs.access(path.join(dir, ...asset.path.split('/')))).rejects.toThrow();
    });

    it('fails explicitly when the source file is missing and leaves the registry path unchanged', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'gone.png', { name: 'Gone' });
      await fs.unlink(path.join(dir, ...asset.path.split('/')));
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      await expect(__testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: 'Project Content/Textures/Walls',
      })).rejects.toThrow(/missing|not found|ENOENT/i);
      const registry = await readRegistry();
      const entry = registry.assets.find((a) => a.id === asset.id);
      expect(entry.path).toBe(asset.path);
      expect(entry.folder).toBe(asset.folder);
    });

    it('refuses a destination collision without overwriting the occupying file', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'src.png', { name: 'Src' });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      const destRel = `Project Content/Textures/Walls/${path.basename(asset.path)}`;
      const destAbs = path.join(dir, ...destRel.split('/'));
      await fs.writeFile(destAbs, Buffer.from('occupying'));
      await expect(__testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: 'Project Content/Textures/Walls',
      })).rejects.toThrow(/already exists|collision|destination/i);
      await fs.access(path.join(dir, ...asset.path.split('/')));
      expect(await fs.readFile(destAbs, 'utf8')).toBe('occupying');
      const registry = await readRegistry();
      expect(registry.assets.find((a) => a.id === asset.id).path).toBe(asset.path);
    });

    it('restores disk and registry when the registry write fails after a move', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'roll.png', { name: 'Roll' });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      __testFailNextWriteRegistry();
      await expect(__testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: 'Project Content/Textures/Walls',
      })).rejects.toThrow(/registry write failed/i);
      await fs.access(path.join(dir, ...asset.path.split('/')));
      const destRel = `Project Content/Textures/Walls/${path.basename(asset.path)}`;
      await expect(fs.access(path.join(dir, ...destRel.split('/')))).rejects.toThrow();
      const registry = await readRegistry();
      expect(registry.assets.find((a) => a.id === asset.id).path).toBe(asset.path);
    });

    it('recovers an interrupted move from the hidden journal', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'crash.png', { name: 'Crash' });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      const destRel = `Project Content/Textures/Walls/${path.basename(asset.path)}`;
      const fromAbs = path.join(dir, ...asset.path.split('/'));
      const toAbs = path.join(dir, ...destRel.split('/'));
      await fs.rename(fromAbs, toAbs);
      await fs.writeFile(path.join(dir, '.bb-folder-op.json'), JSON.stringify({
        schemaVersion: 1,
        phase: 'pending',
        moves: [{ fromAbs, toAbs }],
        createdDirs: [],
        trashed: null,
      }));
      await __testInternals.recoverPendingFolderOps();
      await fs.access(fromAbs);
      await expect(fs.access(toAbs)).rejects.toThrow();
      const registry = await readRegistry();
      expect(registry.assets.find((a) => a.id === asset.id).path).toBe(asset.path);
    });

    it('keeps a completed move when the journal is still pending after the registry write', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'kept.png', { name: 'Kept' });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      const destRel = `Project Content/Textures/Walls/${path.basename(asset.path)}`;
      const fromAbs = path.join(dir, ...asset.path.split('/'));
      const toAbs = path.join(dir, ...destRel.split('/'));
      await fs.rename(fromAbs, toAbs);
      const registry = await readRegistry();
      const entry = registry.assets.find((a) => a.id === asset.id);
      entry.path = destRel;
      entry.folder = 'Project Content/Textures/Walls';
      await fs.writeFile(path.join(dir, 'registry.json'), `${JSON.stringify(registry)}\n`);
      await fs.writeFile(path.join(dir, '.bb-folder-op.json'), JSON.stringify({
        schemaVersion: 1,
        phase: 'pending',
        moves: [{ fromAbs, toAbs }],
        createdDirs: [],
        trashed: null,
      }));
      await __testInternals.recoverPendingFolderOps();
      await fs.access(toAbs);
      await expect(fs.access(fromAbs)).rejects.toThrow();
      const after = await readRegistry();
      expect(after.assets.find((a) => a.id === asset.id).path).toBe(destRel);
    });

    it('restores a definition name when the registry write fails after rename', async () => {
      await freshRoot();
      const { asset } = await canvases.saveCanvasAsset({ canvas: sampleCanvas('Mood Board') });
      __testFailNextWriteRegistry();
      await expect(renameAssetDisplayName(asset.id, 'Hero Board')).rejects.toThrow(/registry write failed/i);
      const onDisk = JSON.parse(await fs.readFile(path.join(dir, asset.path), 'utf8'));
      expect(onDisk.name).toBe('Mood Board');
      const registry = await readRegistry();
      expect(registry.assets.find((a) => a.id === asset.id).name).toBe('Mood Board');
    });

    it('does not move an asset outside the active assets directory', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'bound.png', { name: 'Bound' });
      await expect(__testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: '../outside',
      })).rejects.toThrow();
      const registry = await readRegistry();
      expect(registry.assets.find((a) => a.id === asset.id).path).toBe(asset.path);
      await fs.access(path.join(dir, ...asset.path.split('/')));
    });
  });
});
