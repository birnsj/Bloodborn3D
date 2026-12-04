// @vitest-environment jsdom
/**
 * "Open in Explorer" right-click item for content assets: the dev-server file-manager helper, the
 * client call, the menus that offer it, and the listener that triggers it.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import { fileManagerCommand, revealInFileManager } from '../../vite-plugins/revealInExplorer.js';
import {
  requestRevealAssetInExplorer,
  REVEAL_ASSET_IN_EXPLORER_EVENT,
} from '../editor/assets/revealAssetFolder.js';

const revealApi = vi.hoisted(() => ({ revealAssetInExplorer: vi.fn(async () => ({ ok: true })) }));
const ctx = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('../io/assetFileApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  revealAssetInExplorer: revealApi.revealAssetInExplorer,
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ registry: { assets: [] }, selectAsset: vi.fn(), notify: ctx.notify }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({
    layout: { workspace: 'level' },
    patch: vi.fn(),
    setWorkspace: vi.fn(),
    ensurePanel: vi.fn(),
  }),
}));

const { AssetFolderRevealListener } = await import('../editor/assets/AssetFolderRevealListener.jsx');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('fileManagerCommand', () => {
  it('selects a file in Explorer on Windows and opens a folder directly', () => {
    expect(fileManagerCommand('win32', 'C:\\a\\b.png', true)).toEqual({
      cmd: 'explorer.exe', args: ['/select,C:\\a\\b.png'],
    });
    expect(fileManagerCommand('win32', 'C:\\a', false)).toEqual({ cmd: 'explorer.exe', args: ['C:\\a'] });
  });

  it('has macOS and Linux equivalents', () => {
    expect(fileManagerCommand('darwin', '/a/b.png', true)).toEqual({ cmd: 'open', args: ['-R', '/a/b.png'] });
    expect(fileManagerCommand('linux', '/a/b.png', true).args).toEqual(['/a']);
  });
});

describe('revealInFileManager', () => {
  let dir;
  const spawned = [];
  const spawn = (cmd, args) => {
    spawned.push({ cmd, args });
    return { unref() {} };
  };

  beforeEach(() => {
    spawned.length = 0;
    dir = mkdtempSync(join(tmpdir(), 'bb-reveal-'));
    mkdirSync(join(dir, 'Meshes'));
    writeFileSync(join(dir, 'Meshes', 'rock.glb'), 'x');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('selects an existing file', async () => {
    const file = join(dir, 'Meshes', 'rock.glb');
    const result = await revealInFileManager(file, { platform: 'win32', spawn });
    expect(result).toEqual({ path: file, selected: true });
    expect(spawned).toEqual([{ cmd: 'explorer.exe', args: [`/select,${file}`] }]);
  });

  it('opens the folder when the file is missing but the folder exists', async () => {
    const result = await revealInFileManager(join(dir, 'Meshes', 'gone.glb'), { platform: 'win32', spawn });
    expect(result).toEqual({ path: join(dir, 'Meshes'), selected: false });
    expect(spawned[0].args).toEqual([join(dir, 'Meshes')]);
  });

  it('rejects with NOT_FOUND when the folder is missing too', async () => {
    await expect(revealInFileManager(join(dir, 'Nope', 'x.glb'), { platform: 'win32', spawn }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(spawned).toEqual([]);
  });
});

describe('dev API route', () => {
  it('is a POST route that resolves the path from the registry and contains it', () => {
    const src = readFileSync(join(root, '..', 'vite-plugins', 'assetFileApi.js'), 'utf8');
    const start = src.indexOf("action === 'reveal-in-explorer'");
    expect(start).toBeGreaterThan(-1);
    const route = src.slice(start - 40, start + 700);
    expect(route).toContain("req.method === 'POST'");
    expect(route).toContain('resolveSafeAssetPath(entry.path)');
  });

  it('client posts the asset id', async () => {
    const real = (await vi.importActual('../io/assetFileApi.js')).revealAssetInExplorer;
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
    vi.stubGlobal('fetch', fetchMock);
    await real('mesh_a');
    vi.unstubAllGlobals();
    expect(fetchMock).toHaveBeenCalledWith('/api/assets?action=reveal-in-explorer', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ id: 'mesh_a' }),
    }));
  });
});

describe('menus and listener', () => {
  afterEach(async () => {
    await cleanupMounted();
    revealApi.revealAssetInExplorer.mockClear();
    ctx.notify.mockClear();
  });

  it('Asset Viewer, Outliner and viewport menus offer the shared item', () => {
    for (const rel of [
      'editor/layout/AssetViewer.jsx',
      'editor/layout/SceneOutliner.jsx',
      'editor/viewport/viewportContextMenu.js',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('OPEN_IN_EXPLORER_LABEL');
      expect(src, rel).toContain('requestRevealAssetInExplorer');
    }
  });

  it('asks the server to open Explorer when the event fires', async () => {
    await mount(createElement(AssetFolderRevealListener));
    await act(async () => { requestRevealAssetInExplorer('mesh_a'); });
    expect(revealApi.revealAssetInExplorer).toHaveBeenCalledWith('mesh_a');
    expect(ctx.notify).not.toHaveBeenCalled();
  });

  it('reports a failure to the user', async () => {
    revealApi.revealAssetInExplorer.mockRejectedValueOnce(new Error('Asset folder not found on disk'));
    await mount(createElement(AssetFolderRevealListener));
    await act(async () => { requestRevealAssetInExplorer('mesh_a'); });
    expect(ctx.notify).toHaveBeenCalledWith('Asset folder not found on disk', { dialog: true });
  });

  it('ignores an empty id', () => {
    const seen = [];
    const on = (e) => seen.push(e.detail.assetId);
    window.addEventListener(REVEAL_ASSET_IN_EXPLORER_EVENT, on);
    requestRevealAssetInExplorer('');
    window.removeEventListener(REVEAL_ASSET_IN_EXPLORER_EVENT, on);
    expect(seen).toEqual([]);
  });
});
