import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('workspace tool dock floating tab bars', () => {
  it('keeps floating window tab bars visible on full-screen tool docks', () => {
    const css = read('styles/editor.css');
    expect(css).toContain('.bb-workspace-tool-dock:not(.has-tool-panels) .dv-tabs-and-actions-container');
    expect(css).toMatch(
      /\.bb-workspace-tool-dock \.dv-resize-container \.dv-tabs-and-actions-container\s*\{[^}]*display:\s*flex\s*!important/,
    );
  });

  it('shows tool-dock tab chrome from layout tool visibility and rebinds dock listeners after ready', () => {
    const dock = read('editor/layout/WorkspaceToolDock.jsx');
    expect(dock).toContain('layout[`${id}Visible`]');
    expect(dock).toContain('Subscribe after readyApi');
    expect(dock).toContain('api.onDidAddPanel');
    expect(dock).not.toContain('setHasToolPanels');
  });
});
