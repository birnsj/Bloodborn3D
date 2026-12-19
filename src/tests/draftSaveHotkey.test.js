import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import {
  __testClearDraftSaveRoot,
  clearDraftSaveRoot,
  getActiveDraftSaveRoot,
  markDraftSaveRoot,
} from '../editor/draftSaveHotkey.js';

describe('draftSaveHotkey', () => {
  beforeEach(() => {
    __testClearDraftSaveRoot();
  });

  it('tracks the active draft save root', () => {
    const a = { id: 'a' };
    const b = { id: 'b' };
    markDraftSaveRoot(a);
    expect(getActiveDraftSaveRoot()).toBe(a);
    markDraftSaveRoot(b);
    expect(getActiveDraftSaveRoot()).toBe(b);
    clearDraftSaveRoot(a);
    expect(getActiveDraftSaveRoot()).toBe(b);
    clearDraftSaveRoot(b);
    expect(getActiveDraftSaveRoot()).toBe(null);
  });

  it('draft asset editors register Save All and Ctrl+S hotkey', () => {
    const root = join(process.cwd(), 'src');
    const hosts = [
      ['editor/skybox/SkyboxWorkspace.jsx', 'skybox-draft'],
      ['editor/lensflare/LensflareWorkspace.jsx', 'lensflare-draft'],
      ['editor/assets/TextureEditor.jsx', 'texture-draft'],
      ['editor/materials/useMaterialDraft.js', 'material-draft'],
      ['editor/particles/useParticleDraft.js', 'particle-draft'],
    ];
    for (const [rel, moduleId] of hosts) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src, rel).toContain('registerSaveAllModule');
      expect(src, rel).toContain(moduleId);
    }
    for (const rel of [
      'editor/skybox/SkyboxWorkspace.jsx',
      'editor/lensflare/LensflareWorkspace.jsx',
      'editor/assets/TextureEditor.jsx',
      'editor/materials/MaterialEditorDockPanel.jsx',
      'editor/particles/ParticleEditorDockPanel.jsx',
    ]) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src, rel).toContain('useDraftSaveHotkey');
    }
  });
});
