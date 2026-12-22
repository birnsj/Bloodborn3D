import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(SRC, 'styles/editor.css'), 'utf8');

describe('dock tab chrome', () => {
  it('draws dock and floating tabs as raised tabs on the strip', () => {
    expect(css).toContain('--dv-tabs-and-actions-container-background-color: var(--bb-bg-tabstrip)');
    expect(css).toMatch(/\.dockview-theme-bloodbound \.dv-tab\s*\{[^}]*border-radius:\s*3px 3px 0 0/);
    expect(css).toMatch(/\.dv-groupview \.dv-tab\.dv-active-tab\s*\{[^}]*border-color:\s*var\(--bb-tab-border-active\)/);
    expect(css).toContain('.dockview-theme-bloodbound .dv-tab.dv-inactive-tab');
  });
});
