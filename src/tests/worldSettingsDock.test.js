import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCK_PANELS, PANEL_VISIBILITY_KEYS } from '../editor/layout/dockLayout.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('World Settings dock tab', () => {
  it('registers World Settings as its own dock panel', () => {
    expect(DOCK_PANELS.worldSettings).toEqual({
      id: 'worldSettings',
      component: 'worldSettings',
      title: 'World Settings',
    });
    expect(PANEL_VISIBILITY_KEYS.worldSettings).toBe('worldSettingsVisible');
  });

  it('keeps World Settings out of the Details chrome buttons', () => {
    const details = read('editor/layout/DetailsPanel.jsx');
    const shell = read('editor/layout/DetailsPanelShell.jsx');
    const panels = (read('editor/layout/dockPanels.jsx') + read('editor/layout/dockviewComponents.js'));
    expect(details).not.toContain('WorldSettings');
    expect(details).not.toContain("tab === 'world'");
    expect(shell).not.toContain('World Settings');
    expect(panels).toContain('WorldSettingsPanel');
    expect(panels).toContain('worldSettings: WorldSettingsDockPanel');
  });
});
