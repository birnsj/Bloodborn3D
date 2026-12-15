import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import { isToolDockWorkspace } from '../editor/layout/workspaceToolDock.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

describe('Canvas workspace + tool dock', () => {
  it('is a full top-bar workspace wrapped in a tool dock (not a Level dock panel)', () => {
    expect(WORKSPACES.some((w) => w.id === 'canvas' && w.label === 'Whiteboard')).toBe(true);
    expect(isToolDockWorkspace('canvas')).toBe(true);
    expect(DOCK_PANELS.canvas).toBeUndefined();
    expect(read('editor/layout/EditorShell.jsx')).toContain('CanvasWorkspace');
    expect(read('editor/layout/EditorShell.jsx')).toContain('WorkspaceToolDock');
    expect(read('editor/layout/WorkspaceNav.jsx')).toContain("'canvas'");
    expect(read('editor/canvas/CanvasWorkspace.jsx')).toContain('export function CanvasWorkspace');
  });

  it('opens Image Editor in the workspace tool dock without bouncing to Level', () => {
    const hook = read('editor/imageEdit/useOpenImageEditor.js');
    expect(hook).toContain('isToolDockWorkspace');
    expect(hook).toContain('toolDockApiRef');
    expect(hook).toContain("setWorkspace('level')");
  });

  it('pins External Libraries and Collections on the Canvas art rail', () => {
    const rail = read('editor/canvas/CanvasArtRail.jsx');
    expect(rail).toContain('ProjectArtNavExternalLibraries');
    expect(rail).toContain('ProjectArtNavCollections');
    expect(rail).toContain('bb-canvas-rail__pinned');
    expect(rail).toContain('showExternalLibraries={false}');
    expect(rail).toContain('showCollections={false}');
  });
});
