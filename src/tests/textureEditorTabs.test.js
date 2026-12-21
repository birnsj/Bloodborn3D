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
  closeAllWorkspaceToolPanels,
  closeDockPanel,
  closeFloatingWorkspaceToolPanels,
} from '../editor/layout/dockLayout.js';
import {
  anyToolEditorOpen,
  clearToolEditorPresence,
  getToolEditorPresence,
  setToolEditorPresence,
  syncToolEditorPresenceFromApi,
} from '../editor/layout/toolEditorPresence.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Workspace bar: logo, Level Editor, separator, then Tools', () => {
  it('puts the mark before Level Editor, then a separator and the Tools cluster', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('bb-workspace-nav__logo');
    expect(nav).toContain('TOOL_MARK_URL');
    expect(nav).toContain('bb-workspace-nav__sep');
    expect(nav.indexOf('bb-workspace-nav__logo')).toBeLessThan(nav.indexOf('workspaces.map'));
    expect(nav).toContain("EDITOR_TABS_AFTER = 'level'");
    expect(nav.indexOf('bb-workspace-nav__sep')).toBeGreaterThan(nav.indexOf('ws.id === EDITOR_TABS_AFTER'));
    expect(nav.indexOf('bb-workspace-tools')).toBeGreaterThan(nav.indexOf('bb-workspace-nav__sep'));
    expect(nav).toContain("toolButton('materialEditor', 'Materials'");
    expect(nav).toContain("toolButton('textureEditor', 'Textures'");
    expect(nav.indexOf("toolButton('materialEditor'")).toBeGreaterThan(nav.indexOf('ws.id === EDITOR_TABS_AFTER'));
    expect(nav.indexOf("toolButton('textureEditor'")).toBeGreaterThan(nav.indexOf("toolButton('materialEditor'"));
    expect(WORKSPACES[0].id).toBe('level');
    expect(WORKSPACES[1].id).toBe('characters');
    expect(WORKSPACES.slice(-4).map((w) => w.id)).toEqual(['world', 'scripting', 'dialogue', 'ui']);
  });

  it('draws workspace and tool icons larger than the old 14px glyphs', () => {
    const css = read('styles/editor.css');
    expect(css).toMatch(/\.bb-workspace-tab__icon svg,[\s\S]*?width:\s*20px/);
    expect(css).toMatch(/\.bb-workspace-tool \.bb-workspace-tab__icon svg[\s\S]*?width:\s*20px/);
    expect(css).toMatch(/\.bb-workspace-nav__logo\s*\{[^}]*height:\s*calc\(var\(--bb-workspace-h\) - 6px\)/s);
    expect(css).toMatch(/\.bb-workspace-nav__sep\s*\{[^}]*width:\s*1px/s);
  });

  it('Textures opens the Texture Editor through the same request path as Materials', () => {
    const hook = read('editor/assets/useOpenTextureEditor.js');
    expect(hook).toContain('openTextureEditorPanel');
    expect(hook).toContain("panel: 'textureEditor'");
    expect(hook).toContain('setTextureEditorAssetId');
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'textureEditor'");
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Texture Editor');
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
    expect(nav).toContain('leaveToolEditors(api)');
    expect(nav).toContain('closeAllWorkspaceToolPanels');
    expect(nav).toContain('showToolDockMain');
    expect(nav).toContain('layout.workspace === ws.id');
    expect(nav).not.toContain('&& !toolOpen');
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain('toolEditorVisibilityFromApi');
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain('onClosed');
  });

  it('re-clicking a workspace closes floating and docked tool editors', () => {
    const removed = [];
    const closedGroups = [];
    const floatingParticle = {
      group: { api: { location: { type: 'floating' }, close: () => closedGroups.push('particle') } },
    };
    const dockedMaterial = {
      group: { api: { location: { type: 'grid' } } },
    };
    const api = {
      getPanel: (id) => {
        if (id === 'particleEditor') return floatingParticle;
        if (id === 'materialEditor') return dockedMaterial;
        return null;
      },
      removePanel: (panel) => { removed.push(panel); },
    };
    closeFloatingWorkspaceToolPanels(api);
    expect(closedGroups).toEqual(['particle']);
    expect(removed).toEqual([]);
    closedGroups.length = 0;
    closeAllWorkspaceToolPanels(api);
    expect(closedGroups).toEqual(['particle']);
    expect(removed).toEqual([dockedMaterial]);
    expect(() => closeAllWorkspaceToolPanels(null)).not.toThrow();
  });

  it('closeAllWorkspaceToolPanels also closes floating groups from api.groups', () => {
    const closed = [];
    const floatingGroup = {
      api: { location: { type: 'floating' }, close: () => closed.push('group') },
      panels: [{ id: 'particleEditor' }],
    };
    const api = {
      getPanel: () => null,
      groups: [floatingGroup],
      removePanel: () => {},
    };
    closeAllWorkspaceToolPanels(api);
    expect(closed).toEqual(['group']);
  });

  it('closeDockPanel prefers group.api.close for floating panels', () => {
    const calls = [];
    const floating = {
      group: { api: { location: { type: 'floating' }, close: () => calls.push('groupClose') } },
      api: { close: () => calls.push('panelClose') },
    };
    const api = { removePanel: () => calls.push('remove') };
    closeDockPanel(api, floating);
    expect(calls).toEqual(['groupClose']);
    closeDockPanel(api, { group: { api: { location: { type: 'grid' } } } });
    expect(calls).toEqual(['groupClose', 'remove']);
  });

  it('tracks tool-editor presence for top-bar active state', () => {
    clearToolEditorPresence();
    expect(anyToolEditorOpen()).toBe(false);
    setToolEditorPresence({ particleEditor: true });
    expect(getToolEditorPresence().particleEditor).toBe(true);
    expect(anyToolEditorOpen()).toBe(true);
    syncToolEditorPresenceFromApi({
      getPanel: (id) => (id === 'materialEditor' ? {} : null),
    });
    expect(getToolEditorPresence()).toEqual({
      materialEditor: true,
      textureEditor: false,
      particleEditor: false,
      skyboxEditor: false,
      lensflareEditor: false,
      imageEditor: false,
      charactersEditor: false,
      animationEditor: false,
      videoEditor: false,
    });
    clearToolEditorPresence();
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
