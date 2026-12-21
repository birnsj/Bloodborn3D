import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getSkyboxEditorAssetId,
  setSkyboxEditorAssetId,
  subscribeSkyboxEditorAsset,
} from '../editor/skybox/skyboxEditorSession.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Skybox Editor session', () => {
  it('notifies subscribers only when the asset changes', () => {
    const seen = [];
    const off = subscribeSkyboxEditorAsset((id) => seen.push(id));
    setSkyboxEditorAssetId('sky_a');
    setSkyboxEditorAssetId('sky_a');
    setSkyboxEditorAssetId('sky_b');
    setSkyboxEditorAssetId(null);
    off();
    setSkyboxEditorAssetId('sky_c');
    expect(seen).toEqual(['sky_a', 'sky_b', null]);
    expect(getSkyboxEditorAssetId()).toBe('sky_c');
    setSkyboxEditorAssetId(null);
  });
});

describe('Skybox Editor floating dock wiring', () => {
  it('registers skyboxEditor as a Level dock panel (not a workspace)', () => {
    expect(DOCK_PANELS.skyboxEditor).toMatchObject({
      id: 'skyboxEditor',
      component: 'skyboxEditor',
      title: 'Sky Works',
    });
    expect(WORKSPACES.some((w) => w.id === 'skybox')).toBe(false);
    expect(read('editor/layout/layoutPrefs.js')).not.toContain("id: 'skybox'");
    expect(read('editor/layout/dockviewComponents.js')).toContain('SkyboxEditorDockPanel');
    expect(read('editor/layout/workspaceToolDockComponents.js')).toContain('SkyboxEditorDockPanel');
    expect(read('editor/layout/dockLayout.js')).toContain('openSkyboxEditorPanel');
    expect(read('editor/layout/dockLayout.js')).toContain("skyboxEditor: 'skyboxEditorVisible'");
  });

  it('top-bar Skybox button, Level menu and Asset Viewer open the editor', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('useOpenSkyboxEditor');
    expect(nav).toContain('openSkyboxEditor()');
    expect(nav).toContain('Sky Works');
    expect(nav).toContain("toolButton('skyboxEditor', 'Sky Works'");
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Sky Works');
    const hook = read('editor/skybox/useOpenSkyboxEditor.js');
    expect(hook).toContain('openSkyboxEditorPanel');
    expect(hook).toContain("panel: 'skyboxEditor'");
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'skyboxEditor'");
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain("panel === 'skyboxEditor'");
    const viewer = read('editor/layout/AssetViewer.jsx');
    expect(viewer).toContain("asset?.type === 'skybox'");
    expect(viewer).toContain('useOpenSkyboxEditor');
    expect(viewer).toContain('openSkyboxEditor(asset.id)');
  });

  it('dock panel wraps the Skybox editor body with session-driven asset id', () => {
    const panel = read('editor/skybox/SkyboxEditorDockPanel.jsx');
    expect(panel).toContain('SkyboxWorkspace');
    expect(panel).not.toContain('helpProps');
    const body = read('editor/skybox/SkyboxWorkspace.jsx');
    expect(body).toContain('skyboxEditorSession');
    expect(body).toContain('setSkyboxEditorAssetId');
    expect(body).toContain('useSkyWorksOwnedMap');
    expect(body).not.toContain('beginSkySceneSession');
    expect(body).toContain('setWorkspaceLeaveGuard');
    expect(body).not.toContain('bb-skybox-editor__switch');
    expect(body).toContain('api.setTitle');
  });

  it('maps the skybox asset kind to Skyboxes/', () => {
    expect(ASSET_KINDS.skybox).toBe('skybox');
    expect(folderForKind(ASSET_KINDS.skybox)).toBe('Engine Content/Skyboxes');
  });
});
