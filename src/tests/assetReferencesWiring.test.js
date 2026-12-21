/**
 * Wiring of the asset dependency system into the editor and dev server. Source-level checks, like the
 * other *Wiring tests: they pin where the shared pieces are used so a refactor cannot silently drop the
 * Find References action or the delete warning.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;

describe('Find References wiring', () => {
  it('mounts the provider inside the editor (needs the open level) and the asset browser (needs names)', () => {
    const app = read('src/App.jsx');
    const provider = app.indexOf('<AssetReferencesProvider>');
    expect(provider).toBeGreaterThan(app.indexOf('<EditorProvider>'));
    expect(provider).toBeGreaterThan(app.indexOf('<AssetBrowserProvider>'));
    expect(provider).toBeLessThan(app.indexOf('<EditorShell'));
  });

  it('offers Find References on every Content Browser asset menu (levels and other assets)', () => {
    expect(count(read('src/editor/layout/AssetViewer.jsx'), 'referencesMenuItem(asset.id)')).toBe(2);
  });

  it('offers Find References for characters and animations', () => {
    expect(read('src/editor/characters/CharactersWorkspace.jsx')).toContain('referencesMenuItem(selected.id)');
    expect(read('src/editor/animation/AnimationWorkspace.jsx')).toContain('referencesMenuItem(selectedDoc.id)');
    // The Characters inspector has its own right-click menu; it must offer the same action.
    expect(read('src/editor/characters/CharactersWorkspace.jsx')).toContain('findReferences(selected.id)');
    expect(read('src/editor/characters/CharactersInspectorPanel.jsx')).toContain("label: 'Find References…'");
  });

  it('warns about remaining users before deleting a level, character or animation', () => {
    expect(read('src/editor/assets/useLevelAssetActions.js')).toContain('confirmDelete([asset.id]');
    expect(read('src/editor/characters/CharactersWorkspace.jsx')).toContain('confirmDelete([target.id]');
    expect(read('src/editor/animation/AnimationWorkspace.jsx')).toContain('confirmDelete([target.id]');
    expect(read('src/editor/skybox/SkyboxWorkspace.jsx')).toContain('confirmDelete([draft.id]');
    // The old unconditional confirmations must be gone from those paths.
    expect(read('src/editor/assets/useLevelAssetActions.js')).not.toContain('await confirm(');
  });

  it('serves the graph from a localhost-only, read-only dev API that is registered', () => {
    const plugin = read('vite-plugins/assetReferencesApi.js');
    expect(plugin).toContain('isLocalDevHost');
    expect(plugin).toContain("req.method !== 'GET'");
    expect(read('vite.config.js')).toContain('assetReferencesApiPlugin()');
  });

  it('never persists the graph: nothing writes an index file', () => {
    for (const rel of ['vite-plugins/assetReferencesApi.js', 'vite-plugins/assetReferenceScan.js', 'src/assets/assetDependencies.js']) {
      expect(read(rel), rel).not.toMatch(/writeFile|atomicWrite|localStorage/);
    }
  });
});
