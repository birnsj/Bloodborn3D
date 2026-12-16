import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_KINDS } from '../assets/AssetRegistry.js';
import { pickDefaultTextureAssetId } from '../editor/assets/useOpenTextureEditor.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import {
  activateViewportPanel,
  activateWorkspaceMainPanel,
} from '../editor/layout/dockLayout.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Materials and Textures tabs sit after World Map', () => {
  it('renders both editor tabs directly after the World Map workspace', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain("EDITOR_TABS_AFTER = 'world'");
    expect(nav).toContain('Open the Material Editor window');
    expect(nav).toContain('Open the Texture Editor window');
    expect(nav.indexOf('<span>Materials</span>')).toBeGreaterThan(nav.indexOf('ws.id === EDITOR_TABS_AFTER'));
    expect(nav.indexOf('<span>Textures</span>')).toBeGreaterThan(nav.indexOf('<span>Materials</span>'));
    expect(WORKSPACES[1].id).toBe('world');
  });

  it('Textures opens the Texture Editor through the same request path as Materials', () => {
    const hook = read('editor/assets/useOpenTextureEditor.js');
    expect(hook).toContain('openTextureEditorPanel');
    expect(hook).toContain("panel: 'textureEditor'");
    expect(hook).toContain('setTextureEditorAssetId');
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'textureEditor'");
  });
});

describe('Level Editor tab lands on the Viewport tab', () => {
  it('activateViewportPanel activates only the viewport panel and tolerates a missing dock', () => {
    const calls = [];
    const api = {
      getPanel: (id) => (id === 'viewport' ? { api: { setActive: () => calls.push('viewport') } } : null),
    };
    activateViewportPanel(api);
    expect(calls).toEqual(['viewport']);
    expect(() => activateViewportPanel(null)).not.toThrow();
    expect(() => activateViewportPanel({ getPanel: () => null })).not.toThrow();
  });

  it('the Level Editor tab activates the viewport, or requests it after switching workspace', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain("if (id === 'level') showLevelViewport()");
    expect(nav).toContain('activateViewportPanel(api)');
    expect(nav).toContain("requestPanelOpen({ panel: 'viewport' })");
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'viewport'");
  });

  it('tool-dock workspaces activate workspaceMain when their nav tab is clicked again', () => {
    const calls = [];
    const api = {
      getPanel: (id) => (id === 'workspaceMain'
        ? { api: { setActive: () => calls.push('workspaceMain') } }
        : null),
    };
    activateWorkspaceMainPanel(api);
    expect(calls).toEqual(['workspaceMain']);
    expect(() => activateWorkspaceMainPanel(null)).not.toThrow();
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('activateWorkspaceMainPanel(api)');
    expect(nav).toContain('showToolDockMain');
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain('activateWorkspaceMainPanel(api)');
  });
});

describe('pickDefaultTextureAssetId', () => {
  it('picks the first texture and ignores other kinds', () => {
    const registry = {
      assets: [
        { id: 'mat_a', kind: ASSET_KINDS.material },
        { id: 'tex_b', kind: ASSET_KINDS.texture },
        { id: 'tex_c', kind: ASSET_KINDS.texture },
      ],
    };
    expect(pickDefaultTextureAssetId(registry)).toBe('tex_b');
  });

  it('returns null when the library has no textures', () => {
    expect(pickDefaultTextureAssetId({ assets: [{ id: 'mat_a', kind: ASSET_KINDS.material }] })).toBeNull();
    expect(pickDefaultTextureAssetId(null)).toBeNull();
  });
});
