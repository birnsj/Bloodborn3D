import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import { applyFolderOp } from '../assets/contentFolders.js';
import {
  assetIdsFromDrop,
  canDropAssetsIntoFolder,
  dataTransferHasAssetDrag,
  planAssetFolderMove,
} from '../editor/assets/assetFolderDrop.js';

function fakeTransfer(data = {}) {
  return {
    types: Object.keys(data),
    getData: (type) => data[type] ?? '',
  };
}

function assetTransfer(id) {
  return fakeTransfer({
    [ASSET_DRAG_MIME]: JSON.stringify({ id, kind: 'texture' }),
    'text/plain': id,
  });
}

describe('asset drag onto Content Browser folder', () => {
  it('recognises an Asset Viewer tile drag but not a folder drag', () => {
    expect(dataTransferHasAssetDrag(assetTransfer('t1'))).toBe(true);
    expect(dataTransferHasAssetDrag(fakeTransfer({ 'application/x-bloodbound-content-folder': 'Textures' }))).toBe(false);
    expect(dataTransferHasAssetDrag(null)).toBe(false);
  });

  it('refuses category headers as drop targets', () => {
    const folderMeta = { Props: { kind: 'category' } };
    expect(canDropAssetsIntoFolder('Props', folderMeta)).toBe(false);
    expect(canDropAssetsIntoFolder('Textures', folderMeta)).toBe(true);
    expect(canDropAssetsIntoFolder('', folderMeta)).toBe(false);
  });

  it('moves only the dragged tile when it is not part of the selection', () => {
    expect(assetIdsFromDrop(assetTransfer('t1'), [])).toEqual(['t1']);
    expect(assetIdsFromDrop(assetTransfer('t1'), ['t2', 't3'])).toEqual(['t1']);
  });

  it('moves the whole selection when the dragged tile is one of several selected', () => {
    expect(assetIdsFromDrop(assetTransfer('t2'), ['t1', 't2', 't3'])).toEqual(['t1', 't2', 't3']);
    expect(assetIdsFromDrop(assetTransfer('t2'), ['t2'])).toEqual(['t2']);
  });

  it('falls back to text/plain and tolerates a bad payload', () => {
    expect(assetIdsFromDrop(fakeTransfer({ 'text/plain': 'tex_a' }), [])).toEqual(['tex_a']);
    expect(assetIdsFromDrop(fakeTransfer({ [ASSET_DRAG_MIME]: '{not json', 'text/plain': 'tex_b' }), [])).toEqual(['tex_b']);
    expect(assetIdsFromDrop(fakeTransfer({}), [])).toEqual([]);
  });

  it('skips assets already in the target folder and unknown ids', () => {
    const assets = [
      { id: 'a', name: 'A', folder: 'Textures' },
      { id: 'b', name: 'B', folder: 'Characters/Textures' },
    ];
    const plan = planAssetFolderMove(['a', 'b', 'ghost'], 'Characters/Textures', assets);
    expect(plan.toMove).toEqual([{ id: 'a', name: 'A' }]);
    expect(plan.alreadyThere).toBe(1);
  });

  it('feeds the existing move-asset op: folder changes, level stays refused', () => {
    const registry = {
      folders: ['Textures', 'Characters', 'Characters/Textures'],
      folderMeta: {},
      assets: [
        { id: 'a', kind: 'texture', name: 'A', path: 'Textures/a.png', folder: 'Textures' },
        { id: 'lv', kind: 'level', name: 'L', path: 'Levels/l.json', folder: 'Levels' },
      ],
    };
    const ok = applyFolderOp(registry, { type: 'move-asset', assetId: 'a', folder: 'Characters/Textures' });
    expect(ok.ok).toBe(true);
    expect(ok.registry.assets.find((x) => x.id === 'a').folder).toBe('Characters/Textures');
    expect(applyFolderOp(registry, { type: 'move-asset', assetId: 'lv', folder: 'Characters' }).ok).toBe(false);
  });

  it('asks before moving a folder, never before moving assets', () => {
    const browser = readFileSync(new URL('../editor/layout/ContentBrowser.jsx', import.meta.url), 'utf8');
    const section = (from, to) => browser.slice(browser.indexOf(from), browser.indexOf(to));
    // Both folder re-parenting paths confirm: drop/menu `moveFolder` and drop-beside under another parent.
    expect(section('const moveFolder', 'const reorderFolder')).toContain('confirmFolderMove(path, parent)');
    expect(browser).toContain('folderParentOf(dragPath) !== parent && !(await confirmFolderMove(dragPath, parent))');
    // Asset drops (single or several) go straight through.
    expect(section('const handleAssetDrop', 'const handleDrop')).not.toContain('confirm');
  });

  it('folder drag stays responsive: counts are memoized and repeat dragovers do not re-render', () => {
    const browser = readFileSync(new URL('../editor/layout/ContentBrowser.jsx', import.meta.url), 'utf8');
    const folderNode = browser.slice(browser.indexOf('function FolderNode('));
    expect(folderNode).not.toContain('queryAssets(');
    expect(folderNode).toContain('folderCounts?.get(node.path)');
    expect(browser).toContain('onDropTarget={updateDropTarget}');
    expect(browser).toContain("window.addEventListener('dragend', clear)");
  });

  it('Content Browser folder rows accept asset drops and the tile allows a move', () => {
    const browser = readFileSync(new URL('../editor/layout/ContentBrowser.jsx', import.meta.url), 'utf8');
    expect(browser).toContain('dataTransferHasAssetDrag(e.dataTransfer)');
    expect(browser).toContain("type: 'move-asset'");
    const context = readFileSync(new URL('../editor/assets/AssetBrowserContext.jsx', import.meta.url), 'utf8');
    expect(context).toContain("effectAllowed = 'copyMove'");
  });
});
