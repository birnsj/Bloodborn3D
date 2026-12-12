import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getParticleEditorAssetId,
  setParticleEditorAssetId,
  subscribeParticleEditorAsset,
} from '../editor/particles/particleEditorSession.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Particle Editor session', () => {
  it('notifies subscribers only when the asset changes', () => {
    const seen = [];
    const off = subscribeParticleEditorAsset((id) => seen.push(id));
    setParticleEditorAssetId('fx_a');
    setParticleEditorAssetId('fx_a');
    setParticleEditorAssetId('fx_b');
    setParticleEditorAssetId(null);
    off();
    setParticleEditorAssetId('fx_c');
    expect(seen).toEqual(['fx_a', 'fx_b', null]);
    expect(getParticleEditorAssetId()).toBe('fx_c');
    setParticleEditorAssetId(null);
  });
});

describe('Particle Editor floating dock wiring', () => {
  it('registers particleEditor as a Level dock panel (not a workspace)', () => {
    expect(DOCK_PANELS.particleEditor).toMatchObject({
      id: 'particleEditor',
      component: 'particleEditor',
      title: 'Particle Editor',
    });
    expect(read('editor/layout/layoutPrefs.js')).not.toContain("id: 'particles'");
    expect(read('editor/layout/dockviewComponents.js')).toContain('ParticleEditorDockPanel');
    expect(read('editor/layout/dockLayout.js')).toContain('openParticleEditorPanel');
    expect(read('editor/layout/dockLayout.js')).toContain("particleEditor: 'particleEditorVisible'");
  });

  it('top-bar Particles button, Level menu and Asset Viewer open the editor', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('useOpenParticleEditor');
    expect(nav).toContain('openParticleEditor()');
    expect(nav).toContain('Particles');
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Particle Editor');
    const hook = read('editor/particles/useOpenParticleEditor.js');
    expect(hook).toContain('openParticleEditorPanel');
    expect(hook).toContain("panel: 'particleEditor'");
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'particleEditor'");
    const viewer = read('editor/layout/AssetViewer.jsx');
    expect(viewer).toContain("asset?.type === 'particle'");
    expect(viewer).toContain('openParticleEditorPanel');
  });

  it('dock panel uses draft Save/Cancel and control-level help only on the form', () => {
    const panel = read('editor/particles/ParticleEditorDockPanel.jsx');
    expect(panel).toContain('useParticleDraft');
    expect(panel).toContain('AssetEditorPicker');
    expect(panel).toContain('createNewParticle');
    expect(panel).toContain('duplicateParticle');
    expect(panel).not.toContain('helpProps');
    const form = read('editor/particles/ParticleDefinitionForm.jsx');
    expect(form).toContain('helpProps(');
    expect(form).toContain('particle.emissionRate');
  });

  it('maps the particle asset kind to Particles/', () => {
    expect(ASSET_KINDS.particle).toBe('particle');
    expect(folderForKind(ASSET_KINDS.particle)).toBe('Project Content/Particles');
  });
});
