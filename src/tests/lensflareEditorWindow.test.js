import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getLensflareEditorAssetId,
  setLensflareEditorAssetId,
  subscribeLensflareEditorAsset,
} from '../editor/lensflare/lensflareEditorSession.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Lensflare Editor session', () => {
  it('notifies subscribers only when the asset changes', () => {
    const seen = [];
    const off = subscribeLensflareEditorAsset((id) => seen.push(id));
    setLensflareEditorAssetId('flare_a');
    setLensflareEditorAssetId('flare_a');
    setLensflareEditorAssetId('flare_b');
    setLensflareEditorAssetId(null);
    off();
    setLensflareEditorAssetId('flare_c');
    expect(seen).toEqual(['flare_a', 'flare_b', null]);
    expect(getLensflareEditorAssetId()).toBe('flare_c');
    setLensflareEditorAssetId(null);
  });
});

describe('Lensflare Editor floating dock wiring', () => {
  it('registers lensflareEditor as a Level dock panel (not a workspace)', () => {
    expect(DOCK_PANELS.lensflareEditor).toMatchObject({
      id: 'lensflareEditor',
      component: 'lensflareEditor',
      title: 'Light Works',
    });
    expect(WORKSPACES.some((w) => w.id === 'lensflare')).toBe(false);
    expect(read('editor/layout/layoutPrefs.js')).not.toContain("id: 'lensflare'");
    expect(read('editor/layout/dockviewComponents.js')).toContain('LensflareEditorDockPanel');
    expect(read('editor/layout/workspaceToolDockComponents.js')).toContain('LensflareEditorDockPanel');
    expect(read('editor/layout/dockLayout.js')).toContain('openLensflareEditorPanel');
    expect(read('editor/layout/dockLayout.js')).toContain("lensflareEditor: 'lensflareEditorVisible'");
  });

  it('top-bar Light Works button, Level menu and Asset Viewer open the editor', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('useOpenLensflareEditor');
    expect(nav).toContain('openLensflareEditor()');
    expect(nav).toContain('Open the Light Works window');
    expect(nav).toContain("toolButton('lensflareEditor', 'Light Works'");
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Light Works');
    const hook = read('editor/lensflare/useOpenLensflareEditor.js');
    expect(hook).toContain('openLensflareEditorPanel');
    expect(hook).toContain("panel: 'lensflareEditor'");
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'lensflareEditor'");
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain("panel === 'lensflareEditor'");
    const viewer = read('editor/layout/AssetViewer.jsx');
    expect(viewer).toContain("asset?.type === 'lensflare'");
    expect(viewer).toContain('useOpenLensflareEditor');
    expect(viewer).toContain('openLensflareEditor(asset.id)');
  });

  it('dock panel wraps the Lensflare editor body with session-driven asset id', () => {
    const panel = read('editor/lensflare/LensflareEditorDockPanel.jsx');
    expect(panel).toContain('LensflareWorkspace');
    expect(panel).not.toContain('helpProps');
    const body = read('editor/lensflare/LensflareWorkspace.jsx');
    expect(body).toContain('lensflareEditorSession');
    expect(body).toContain('setLensflareEditorAssetId');
    expect(body).not.toContain('setWorkspaceLeaveGuard');
    expect(body).toContain('api.setTitle');
  });

  it('maps the lensflare asset kind to Lensflares/', () => {
    expect(ASSET_KINDS.lensflare).toBe('lensflare');
    expect(folderForKind(ASSET_KINDS.lensflare)).toBe('Engine Content/Lensflares');
  });
});
