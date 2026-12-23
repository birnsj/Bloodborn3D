import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clampLayout } from '../editor/layout/layoutPrefs.js';
import {
  dockablePanelForWorkspace,
  isDockHostWorkspace,
  isDockableWorkspace,
} from '../editor/layout/workspaceToolDock.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Avatars / Motion Shop / Movie Works dockable windows', () => {
  it('treats those three as dockable windows over the fullscreen shells', () => {
    expect(isDockableWorkspace('characters')).toBe(true);
    expect(isDockableWorkspace('animation')).toBe(true);
    expect(isDockableWorkspace('video')).toBe(true);
    expect(dockablePanelForWorkspace('characters')).toBe('charactersEditor');
    expect(dockablePanelForWorkspace('animation')).toBe('animationEditor');
    expect(dockablePanelForWorkspace('video')).toBe('videoEditor');
    expect(isDockHostWorkspace('level')).toBe(true);
    expect(isDockHostWorkspace('projectArt')).toBe(true);
    expect(isDockHostWorkspace('ai')).toBe(true);
    expect(isDockHostWorkspace('canvas')).toBe(true);
    expect(isDockHostWorkspace('scripting')).toBe(false);
    expect(clampLayout({ workspace: 'world' }).workspace).toBe('level');
    expect(DOCK_PANELS.charactersEditor.title).toBe('Avatars');
    expect(DOCK_PANELS.animationEditor.title).toBe('Motion Shop');
    expect(DOCK_PANELS.videoEditor.title).toBe('Movie Works');
  });

  it('does not mount those editors as fullscreen workspace bodies', () => {
    const shell = read('editor/layout/EditorShell.jsx');
    expect(shell).not.toContain('LazyCharactersWorkspace');
    expect(shell).not.toContain('LazyAnimationWorkspace');
    expect(shell).not.toContain('LazyVideoEditorWorkspace');
    expect(shell).toContain("layout.workspace === 'projectArt'");
    expect(shell).toContain("layout.workspace === 'ai'");
    expect(shell).toContain("layout.workspace === 'canvas'");
    expect(read('editor/layout/dockviewComponents.js')).toContain('charactersEditor');
    expect(read('editor/layout/workspaceToolDockComponents.js')).toContain('videoEditor');
  });

  it('opens them through the shared dockable-editor hook', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain("useOpenDockableEditor('characters')");
    expect(nav).toContain('isDockableWorkspace');
    const hook = read('editor/layout/useOpenDockableEditor.js');
    expect(hook).toContain('openFloatingEditorByKey');
    expect(hook).toContain("setWorkspace('level')");
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'charactersEditor'");
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain("panel === 'charactersEditor'");
    expect(read('editor/layout/workspaceLayouts/schema.js')).toContain('charactersEditorVisible');
  });

  it('migrates a saved Characters / Animation / Movie workspace onto Level and reopens the window', () => {
    expect(clampLayout({ workspace: 'characters' })).toMatchObject({
      workspace: 'level',
      charactersEditorVisible: true,
    });
    expect(clampLayout({ workspace: 'animation' })).toMatchObject({
      workspace: 'level',
      animationEditorVisible: true,
    });
    expect(clampLayout({ workspace: 'video' })).toMatchObject({
      workspace: 'level',
      videoEditorVisible: true,
    });
  });
});
