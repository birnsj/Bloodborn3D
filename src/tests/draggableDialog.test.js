import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clampDialogPosition } from '../ui/dialogs/useDraggableDialog.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('draggable dialog', () => {
  it('clamps the dialog card inside the viewport', () => {
    expect(clampDialogPosition(
      { left: -40, top: -20, width: 200, height: 100 },
      { width: 800, height: 600 },
    )).toEqual({ left: 8, top: 8 });

    expect(clampDialogPosition(
      { left: 700, top: 550, width: 200, height: 100 },
      { width: 800, height: 600 },
    )).toEqual({ left: 592, top: 492 });
  });

  it('wires useDraggableDialog into modal popup dialogs', () => {
    const files = [
      'editor/EditorSettingsDialog.jsx',
      'ui/hoverHelp/EncyclopediaDialog.jsx',
      'ui/hoverHelp/KeyboardShortcutsDialog.jsx',
      'ui/dialogs/EditorDialogContext.jsx',
      'ui/TextureMapInspectDialog.jsx',
      'editor/layout/AssetViewer.jsx',
    ];
    for (const rel of files) {
      const src = read(rel);
      expect(src, rel).toContain('useDraggableDialog');
      expect(src, rel).toContain('headerDragProps');
      expect(src, rel).toContain('dialogRef');
    }
  });

  it('alert/confirm dialogs use editor panel chrome and primary actions', () => {
    const dialog = read('ui/dialogs/EditorDialogContext.jsx');
    expect(dialog).toContain('bb-dialog__header--window');
    expect(dialog).toContain('bb-dialog__footer');
    expect(dialog).toContain('bb-btn--primary');
    expect(dialog).toContain('bb-btn--record');
    expect(dialog).toContain("active.tone === 'danger'");

    const css = read('styles/editor.css');
    expect(css).toMatch(/\.bb-dialog__footer\s*\{[^}]*justify-content:\s*flex-end/s);
    expect(css).toMatch(/\.bb-dialog__header\s*\{[^}]*--bb-bg-panel-header/s);
    expect(css).toMatch(/\.bb-dialog__footer\s*\{[^}]*--bb-bg-panel-header/s);
  });
});
