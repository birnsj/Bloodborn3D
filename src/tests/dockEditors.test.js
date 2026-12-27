import { describe, expect, it } from 'vitest';
import {
  TOOL_DOCK_WORKSPACES,
  WORKSPACE_MAIN_PANEL_ID,
  WORKSPACE_TOOL_PANEL_IDS,
  isToolDockWorkspace,
} from '../editor/layout/workspaceToolDock.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';

describe('workspace tool dock (floats into full workspaces)', () => {
  it('keeps Level / Project Art / AI Assets / Whiteboard as dock hosts', () => {
    expect(TOOL_DOCK_WORKSPACES).toEqual(['projectArt', 'ai', 'canvas']);
    for (const id of TOOL_DOCK_WORKSPACES) {
      expect(isToolDockWorkspace(id)).toBe(true);
      expect(WORKSPACES.some((w) => w.id === id)).toBe(true);
    }
    expect(isToolDockWorkspace('characters')).toBe(false);
    expect(isToolDockWorkspace('animation')).toBe(false);
    expect(isToolDockWorkspace('video')).toBe(false);
    expect(WORKSPACES.map((w) => w.id)).toEqual([
      'level',
      'characters',
      'animation',
      'video',
      'projectArt',
      'ai',
      'canvas',
      'scripting',
      'dialogue',
      'ui',
    ]);
    expect(WORKSPACES.find((w) => w.id === 'video')?.label).toBe('Movie Works');
    expect(WORKSPACES.find((w) => w.id === 'characters')?.label).toBe('Avatars');
    expect(WORKSPACES.find((w) => w.id === 'animation')?.label).toBe('Motion Shop');
  });

  it('registers Image / Material / Texture / Particle / Skybox / Lensflare / Avatars / Motion Shop / Movie Works as shared tool panels', () => {
    expect(WORKSPACE_TOOL_PANEL_IDS).toEqual([
      'imageEditor',
      'materialEditor',
      'prefabEditor',
      'textureEditor',
      'particleEditor',
      'skyboxEditor',
      'lensflareEditor',
      'charactersEditor',
      'animationEditor',
      'videoEditor',
    ]);
    for (const id of WORKSPACE_TOOL_PANEL_IDS) {
      expect(DOCK_PANELS[id]?.id).toBe(id);
    }
    expect(WORKSPACE_MAIN_PANEL_ID).toBe('workspaceMain');
    expect(DOCK_PANELS.canvas).toBeUndefined();
    expect(DOCK_PANELS.projectArt).toBeUndefined();
  });
});
