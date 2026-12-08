/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  attachFloatingTitlebarClose,
  _closeFloatingGroupForTitlebarForTests as closeFloatingGroupForTitlebar,
} from '../editor/layout/floatingTitlebarClose.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('window close button', () => {
  it('wires WindowCloseButton into modal and float headers', () => {
    const files = [
      'editor/EditorSettingsDialog.jsx',
      'ui/hoverHelp/EncyclopediaDialog.jsx',
      'ui/hoverHelp/KeyboardShortcutsDialog.jsx',
      'ui/dialogs/EditorDialogContext.jsx',
      'ui/TextureMapInspectDialog.jsx',
      'editor/layout/AssetViewer.jsx',
      'editor/projectArt/ProjectArtFloatViewer.jsx',
    ];
    for (const rel of files) {
      expect(read(rel), rel).toContain('WindowCloseButton');
      expect(read(rel), rel).toContain('bb-dialog__header--window');
    }
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain('attachFloatingTitlebarClose');
  });

  it('floating panels use the shared × and lower-left drag grip', () => {
    const floats = [
      'editor/askChatgpt/AskChatgptPanel.jsx',
      'editor/checklists/ChecklistPanel.jsx',
      'tutorials/TutorialsPanel.jsx',
      'editor/projectArt/ProjectArtFloatViewer.jsx',
    ];
    for (const rel of floats) {
      expect(read(rel), rel).toContain('WindowCloseButton');
      expect(read(rel), rel).toContain('FloatingWindowDragHandle');
    }
    expect(read('styles/editor.css')).toMatch(/\.bb-floating-drag-handle\s*\{/);
  });

  it('closes floating groups from a titlebar host', () => {
    const close = vi.fn();
    const groupEl = { tagName: 'DIV' };
    const host = {
      contains: (el) => el === groupEl,
    };
    const titlebar = {
      closest: (sel) => (sel?.includes('resize-container') ? host : null),
      parentElement: host,
    };
    closeFloatingGroupForTitlebar({
      groups: [
        {
          element: groupEl,
          api: { location: { type: 'floating' }, close },
          panels: [],
        },
      ],
    }, titlebar);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('injects a close button and lower-left drag grip into floating titlebars', () => {
    const root = document.createElement('div');
    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container dv-resize-container-with-titlebar';
    overlay.style.left = '40px';
    overlay.style.top = '60px';
    const titlebar = document.createElement('div');
    titlebar.className = 'dv-floating-titlebar';
    overlay.appendChild(titlebar);
    root.appendChild(overlay);
    const api = { groups: [] };
    const dispose = attachFloatingTitlebarClose(api, root);
    expect(titlebar.querySelector('[data-bb-float-close]')).toBeTruthy();
    expect(overlay.querySelector('[data-bb-float-drag]')).toBeTruthy();
    dispose();
    expect(titlebar.querySelector('[data-bb-float-close]')).toBeNull();
    expect(overlay.querySelector('[data-bb-float-drag]')).toBeNull();
  });
});
