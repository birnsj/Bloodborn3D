/**
 * Image Editor controls: collapsible sections with a Collapse All / Expand All button, the same
 * pattern as the Texture Editor sidebar and Details.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

const FILES = [
  'editor/imageEdit/ImageEditPanel.jsx',
  'editor/imageEdit/ImageEditViewControls.jsx',
  'editor/imageEdit/ImageEditUpscaleSection.jsx',
  'editor/imageEdit/ImageEditSendSection.jsx',
];
const all = FILES.map(read).join('\n');

describe('Image Editor: collapsible sections', () => {
  it('wraps the controls in a CollapsibleGroup with a Collapse All toolbar', () => {
    const panel = read('editor/imageEdit/ImageEditPanel.jsx');
    expect(panel).toMatch(/<CollapsibleGroup showControls=\{false\} storagePrefixes=\{\['imageEditor\.'\]\}>/);
    expect(panel).toContain('<CollapsibleGroupToolbar');
    expect(panel).toContain("collapseHelpProps={helpProps('details.collapseAll')}");
  });

  it('every control group is a Collapsible with its own imageEditor.* storage key', () => {
    const keys = [...all.matchAll(/<Collapsible title="([^"]+)" storageKey="(imageEditor\.[a-z]+)"/g)];
    expect(keys.map((m) => m[1])).toEqual([
      'Orientation', 'Crop', 'Size', 'Adjust', 'View', 'Grid &amp; Snap', 'Upscale', 'Send to',
    ].sort((a, b) => all.indexOf(`title="${a}"`) - all.indexOf(`title="${b}"`)));
    const storageKeys = keys.map((m) => m[2]);
    expect(new Set(storageKeys).size).toBe(storageKeys.length);
    expect(storageKeys).toHaveLength(8);
    // The old always-open headings are gone.
    expect(all).not.toMatch(/<section className="bb-ie__group">/);
    expect(all).not.toMatch(/<h3>/);
  });

  it('puts no hover help on the collapsible chrome (control-level help only)', () => {
    expect(all).not.toMatch(/<Collapsible [^>]*helpProps/);
    expect(all).not.toMatch(/<CollapsibleGroup [^>]*helpProps/);
  });

  it('styles it like the Texture Editor sidebar', () => {
    const css = read('styles/imageEdit.css');
    expect(css).toContain('.bb-ie__toolbar');
    expect(css).toContain('.bb-ie__controls .bb-collapse');
    expect(css).not.toContain('.bb-ie__group h3');
  });

  it('wraps Send to / footer button rows so labels are not clipped in a narrow panel', () => {
    const css = read('styles/imageEdit.css');
    const row = css.match(/\.bb-ie__row\s*\{[^}]+\}/)?.[0] || '';
    const footer = css.match(/\.bb-ie__footer\s*\{[^}]+\}/)?.[0] || '';
    expect(row).toMatch(/flex-wrap:\s*wrap/);
    expect(footer).toMatch(/flex-wrap:\s*wrap/);
  });
});
