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
      title: 'Visual FX',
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
    expect(nav).toContain('Visual FX');
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Visual FX');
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
    expect(panel).toContain('particleListLabel');
    expect(panel).toContain('createNewParticle');
    expect(panel).toContain('duplicateParticle');
    expect(panel).not.toContain('helpProps');
    const form = read('editor/particles/ParticleDefinitionForm.jsx');
    expect(form).toContain('helpProps(');
    expect(form).toContain('bb-particle-editor__description');
    expect(form).toContain('rows={6}');
    expect(form).toContain('particle.emissionRate');
    expect(form).toContain('particle.direction');
    expect(form).toContain('EMITTER_DIRECTION_PRESETS');
    expect(form).toContain('directionVectorFromPresetId');
  });

  it('generate strip uses offline random composer (no OpenAI spend)', () => {
    const strip = read('editor/particles/ParticleAiGenerateStrip.jsx');
    expect(strip).toContain('generateRandomParticleEffect');
    expect(strip).toContain('randomizeParticleEffect');
    expect(strip).toContain('refineRandomParticleEffect');
    expect(strip).not.toContain('fetchOpenAiStatus');
    expect(strip).toContain('Generate');
    expect(strip).toContain('Refine');
    expect(strip).toContain('particle.aiRandomRefine');
    expect(strip).toContain('Re-roll');
    expect(strip).toContain('Flipbook');
    expect(strip).toContain('includeFlipbooks');
    expect(strip).toContain('Emitter');
    expect(strip).toContain('includeEmitters');
    expect(strip).toContain('emitterLoop');
    expect(strip).toContain('flipbookLoop');
    expect(strip).toContain('OpenArtDrawControls');
    expect(strip).toContain('bb-particle-ai__types');
    expect(strip).toContain('emitterColorRandom');
    expect(strip).toContain('flipbookColorRandom');
    expect(strip).toContain('type="range"');
    expect(strip).toContain('bb-particle-ai__palette');
    expect(strip).toContain('hueToHex');
    expect(strip).toContain('Random');
    expect(strip).toContain('Keep colours');
    expect(strip).toContain('Greyscale');
    expect(strip).toContain('Style');
    expect(strip).toContain('particle.openArtStyle');
    expect(strip).toContain('What to generate');
    expect(strip).toContain('is-idle');
    expect(strip).toContain('Random generate');
    expect(strip).toContain('OpenArt Generate');
    expect(strip).toContain('title="Generate"');
    expect(strip).toContain('storageKey="particle.generate"');
    expect(strip).toContain('<span>Emitters</span>');
    expect(strip).toContain('<span>Flipbook</span>');
    expect(strip).toContain('particle.fxPromptPreset');
    expect(strip).toContain('particle.fxFlipbookPreset');
    const editor = read('editor/particles/ParticleEditor.jsx');
    expect(editor).toContain('<ParticleDefinitionForm');
    expect(editor).toContain('<ParticleAiGenerateStrip');
    const formSrc = read('editor/particles/ParticleDefinitionForm.jsx');
    expect(formSrc).toContain('{children}');
    expect(strip).toContain('Refine prompt');
    expect(read('editor/particles/ParticleEditorDockPanel.jsx')).toContain('readLatestParticleOpenArt');
    expect(read('editor/particles/ParticleEditorDockPanel.jsx')).toContain('resolveParticleEditorAssetId');
  });

  it('preview uses Level-like navigation, Orbit / Floor toggles, Sky Box and ViewHelper', () => {
    const canvas = read('editor/particles/ParticlePreviewCanvas.jsx');
    expect(canvas).toContain('createPreviewCameraRig');
    expect(canvas).toContain('ViewportLayout');
    expect(canvas).toContain('previewChips="particles"');
    expect(canvas).toContain('PREVIEW_VIEWPORT_STORAGE.particles');
    expect(canvas).toContain('applyPreviewSky');
    expect(canvas).toContain('classicOrbit');
    expect(canvas).toContain('showFloor');
    expect(canvas).toContain('setShowFloor');
    expect(canvas).toContain('showPivot');
    expect(canvas).toContain('setShowPivot');
    expect(canvas).toContain('createParticlePreviewPivot');
    expect(canvas).toContain('CircleGeometry');
    expect(canvas).toMatch(/ground\.position\.y\s*=\s*0/);
    expect(canvas).toMatch(/depthWrite:\s*false/);
    expect(canvas).toContain('previewFit: true');
    expect(canvas).toContain('rebuildVisual');
    expect(canvas).toMatch(/\}, \[assetResolver, multiVpHost\]\);/);
    expect(canvas).toMatch(/\}, \[defKey, assetResolver\]\);/);
    expect(canvas).not.toContain('[assetResolver, defKey, definition]');
    expect(canvas).not.toContain('GridHelper');
    expect(canvas).not.toContain('PlaneGeometry');
    const parts = read('editor/particles/ParticlePreviewParts.jsx');
    expect(parts).toContain('PreviewSkyOverlay');
    expect(parts).toContain('ParticlePreviewCanvas');
    const showSets = read('editor/viewport/viewportShowSets.js');
    expect(showSets).toContain('Orbit');
    expect(showSets).toContain('Floor');
    expect(showSets).toContain('Pivot');
    expect(showSets).toContain('characters.classicOrbit');
    expect(showSets).toContain('materials.previewFloor');
    expect(showSets).toContain('particles.previewPivot');
    const editor = read('editor/particles/ParticleEditor.jsx');
    expect(editor).toContain('ParticlePreviewStage');
    expect(editor).toContain('preview.classicOrbit');
    expect(editor).toContain('preview.showFloor');
    expect(editor).toContain('preview.showPivot');
    const panel = read('editor/particles/ParticleEditorDockPanel.jsx');
    expect(panel).toContain('subscribePreviewSkyPrefs');
    expect(panel).toContain('setPreviewSkyPrefs');
    expect(panel).toContain('appliedPreviewSky');
    expect(panel).toContain('classicOrbit');
    expect(panel).toContain('showFloor');
    expect(panel).toContain('getParticlePreviewPrefs');
    // Fog/PP off by default — level world look blanks the small preview otherwise.
    expect(read('editor/materials/previewStagePrefs.js')).toContain('showFog: false');
    expect(read('editor/materials/previewStagePrefs.js')).toContain('showPostProcessing: false');
  });

  it('maps the particle asset kind to Particles/', () => {
    expect(ASSET_KINDS.particle).toBe('particle');
    expect(folderForKind(ASSET_KINDS.particle)).toBe('Project Content/Particles');
  });
});
