import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { CANONICAL_KIND_ROOTS } from '../assets/assetDiskLayout.js';
import { toCatalogAsset } from '../assets/assetCatalog.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import {
  createCanvas,
  createStickyItem,
  normalizeCanvas,
} from '../core/canvasDoc.js';

const api = await import('../../vite-plugins/assetFileApi.js');
const canvases = await import('../../vite-plugins/canvasAssets.js');

function sampleCanvas(name = 'Mood Board') {
  return createCanvas({
    name,
    items: [createStickyItem({ id: 'n1', text: 'Idea' })],
  });
}

describe('canvas assets: kind plumbing', () => {
  it('is a registry kind that lives in Canvases/', () => {
    expect(ASSET_KINDS.canvas).toBe('canvas');
    expect(folderForKind('canvas')).toBe('Project Content/Canvases');
    expect(CANONICAL_KIND_ROOTS.canvases).toBe('Canvases');
  });

  it('shows in the Content Browser with an item count', () => {
    const entry = {
      id: 'cv_1',
      kind: 'canvas',
      name: 'Board',
      folder: 'Project Content/Canvases',
      path: 'Project Content/Canvases/cv_1.json',
      meta: { itemCount: 4 },
    };
    const card = toCatalogAsset(entry, null, { registry: { assets: [entry], folders: [] } });
    expect(card.preview).toMatchObject({ kind: 'icon', icon: 'canvas', note: 'Canvas · 4 items' });
  });

  it('opens as a top-bar workspace with a tool dock host', () => {
    expect(WORKSPACES.some((w) => w.id === 'canvas' && w.label === 'Whiteboard')).toBe(true);
  });
});

describe('canvas assets: saving and loading', () => {
  let dir;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-canvas-'));
    api.__testSetAssetRoots(dir);
  });

  afterEach(async () => {
    api.__testResetAssetRoots();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('saves a new canvas as JSON in Canvases/ and registers it', async () => {
    const doc = sampleCanvas();
    const { asset } = await canvases.saveCanvasAsset({ canvas: doc });
    expect(asset).toMatchObject({ kind: 'canvas', name: 'Mood Board', folder: 'Canvases' });
    expect(asset.id).toMatch(/^cv_[0-9a-f]{12}$/);
    expect(asset.meta).toMatchObject({ itemCount: 1, connectorCount: 0 });
    const onDisk = JSON.parse(await fs.readFile(path.join(dir, asset.path), 'utf8'));
    expect(normalizeCanvas(onDisk).items[0].text).toBe('Idea');
    const registry = await api.readRegistry();
    expect(registry.assets.find((a) => a.id === asset.id)).toBeTruthy();
    expect(registry.folders).toContain('Canvases');
  });

  it('saving again with the id overwrites the same file', async () => {
    const first = await canvases.saveCanvasAsset({ canvas: sampleCanvas('A') });
    const second = await canvases.saveCanvasAsset({
      id: first.asset.id,
      canvas: sampleCanvas('B'),
    });
    expect(second.asset.id).toBe(first.asset.id);
    expect(second.asset.name).toBe('B');
    const registry = await api.readRegistry();
    expect(registry.assets.filter((a) => a.kind === 'canvas')).toHaveLength(1);
  });

  it('reads a saved canvas back unchanged', async () => {
    const doc = sampleCanvas();
    const { asset } = await canvases.saveCanvasAsset({ canvas: doc });
    const loaded = await canvases.readCanvasAsset(asset.id);
    expect(loaded.canvas.name).toBe(doc.name);
    expect(loaded.canvas.items[0].text).toBe('Idea');
  });

  it('refuses invalid canvas JSON and writes nothing', async () => {
    await expect(canvases.saveCanvasAsset({ canvas: { schemaVersion: 99 } }))
      .rejects.toMatchObject({ code: 'INVALID_CANVAS' });
    expect((await api.readRegistry()).assets.filter((a) => a.kind === 'canvas')).toHaveLength(0);
  });

  it('still loads a board that remains at the leftover Canvases/ path', async () => {
    const { asset } = await canvases.saveCanvasAsset({ canvas: sampleCanvas('Legacy') });
    const registry = await api.readRegistry();
    const entry = registry.assets.find((a) => a.id === asset.id);
    const legacyPath = `Canvases/${asset.id}.json`;
    await fs.mkdir(path.join(dir, 'Canvases'), { recursive: true });
    await fs.rename(path.join(dir, entry.path), path.join(dir, legacyPath));
    const loaded = await canvases.readCanvasAsset(asset.id);
    expect(loaded.canvas.name).toBe('Legacy');
  });

  it('deletes a canvas asset and its file', async () => {
    const { asset } = await canvases.saveCanvasAsset({ canvas: sampleCanvas() });
    await canvases.deleteCanvasAsset(asset.id);
    await expect(canvases.readCanvasAsset(asset.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await api.readRegistry()).assets.filter((a) => a.kind === 'canvas')).toHaveLength(0);
  });
});
