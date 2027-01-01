import { describe, expect, it, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clampHoverHelpPrefs,
  loadHoverHelpPrefs,
  saveHoverHelpPrefs,
  HOVER_HELP_STORAGE_KEY,
  DEFAULT_HOVER_HELP_PREFS,
} from '../ui/hoverHelp/hoverHelpPrefs.js';
import { getHelpEntry, listHelpIds, HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';
import { positionHoverHelp } from '../ui/hoverHelp/position.js';
import { helpProps, tutorialProps } from '../ui/hoverHelp/helpProps.js';

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function installMemoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

describe('hover help prefs', () => {
  beforeEach(() => {
    installMemoryStorage();
    localStorage.removeItem(HOVER_HELP_STORAGE_KEY);
  });

  it('defaults to enabled with 500ms delay', () => {
    expect(loadHoverHelpPrefs()).toEqual(DEFAULT_HOVER_HELP_PREFS);
  });

  it('persists showHoverHelp preference', () => {
    saveHoverHelpPrefs({ showHoverHelp: false, delayMs: 500 });
    expect(loadHoverHelpPrefs().showHoverHelp).toBe(false);
    saveHoverHelpPrefs({ showHoverHelp: true });
    expect(loadHoverHelpPrefs().showHoverHelp).toBe(true);
  });

  it('clamps delay to a safe range', () => {
    expect(clampHoverHelpPrefs({ delayMs: 10 }).delayMs).toBe(100);
    expect(clampHoverHelpPrefs({ delayMs: 9000 }).delayMs).toBe(2000);
  });
});

describe('hover help content', () => {
  it('covers required starter areas', () => {
    const ids = listHelpIds();
    const requiredPrefixes = [
      'toolbar.',
      'details.',
      'outliner.',
      'content.',
      'assetViewer.',
      'viewport.',
      'settings.',
      'panel.',
      'workspace.',
      'projectArt.',
      'openart.',
    ];
    for (const prefix of requiredPrefixes) {
      expect(ids.some((id) => id.startsWith(prefix))).toBe(true);
    }
    // Grid size vs snap toggle are separate toolbar controls.
    expect(getHelpEntry('toolbar.grid')?.title).toBe('Move Grid');
    expect(getHelpEntry('toolbar.gridExtent')?.title).toBe('Grid Extent');
    expect(getHelpEntry('toolbar.gridSnap')?.title).toBe('Enable Snap');
    expect(getHelpEntry('toolbar.surface')?.title).toBe('Surface Selection');
    expect(getHelpEntry('toolbar.geometryFace')?.title).toBe('Geometry Face');
    expect(getHelpEntry('viewport.camera')?.title).toBe('Camera Mode');
    expect(getHelpEntry('viewport.cameraBookmarks')?.title).toBe('Camera Bookmarks');
    expect(getHelpEntry('viewport.cameraBookmarks')?.body?.toLowerCase()).toContain('level');
    expect(getHelpEntry('details.prefab.apply')?.title).toBe('Apply Source');
    expect(getHelpEntry('content.asset')?.body?.toLowerCase()).toContain('face');
    expect(getHelpEntry('content.asset')?.tips?.toLowerCase()).toMatch(/rename/);
    expect(getHelpEntry('content.asset')?.tips?.toLowerCase()).toMatch(/duplicate/);
    expect(getHelpEntry('content.folder')?.tips?.toLowerCase()).toMatch(/public\/assets/);
    expect(getHelpEntry('content.folder')?.tips?.toLowerCase()).not.toMatch(/virtual/);
    expect(getHelpEntry('content.asset.move')?.body?.toLowerCase()).toMatch(/relocates|moves.*file|on disk/);
    expect(getHelpEntry('workspace.skybox')?.tips?.toLowerCase()).toMatch(/preview/);
    expect(getHelpEntry('panel.layers')?.tips?.toLowerCase()).toMatch(/layers button|level toolbar/);
    expect(getHelpEntry('openart.generatePrompt')?.title).toBe('Compose Prompt');
    expect(getHelpEntry('projectArt.action.sendRegion')?.body?.toLowerCase()).toMatch(/crop/);
    expect(getHelpEntry('missing')).toBeNull();
  });

  it('wires every helpProps id used in the editor UI', async () => {
    const { HELP_CONTENT: content } = await import('../ui/hoverHelp/helpContent.js');
    const required = [
      'toolbar.surface',
      'toolbar.align',
      'toolbar.snap',
      'toolbar.snapTwoD',
      'toolbar.geometryFace',
      'toolbar.geometryEdge',
      'toolbar.geometryVertex',
      'viewport.camera',
      'viewport.cameraBookmarks',
      'viewport.display',
      'viewport.show',
      'viewport.showGrid',
      'viewport.gameView',
      'viewport.showFog',
      'viewport.showLensflare',
      'viewport.showPostProcessing',
      'viewport.layout',
      'viewport.reset',
      'viewport.maximize',
      'viewport.focus',
      'world.scene',
      'world.fog',
      'world.scene.atmosphere',
      'world.scene.mist',
      'world.scene.noise',
      'world.scene.noiseStrength',
      'world.scene.noiseScale',
      'world.scene.noiseSpeed',
      'world.scene.noiseOpacity',
      'world.scene.noiseContrast',
      'world.scene.noiseCoverage',
      'world.scene.noiseSheetSize',
      'world.scene.noiseFollowLag',
      'world.scene.volumetric',
      'world.scene.volumetricLight',
      'world.scene.volumetricLightIntensity',
      'world.scene.environment',
      'world.scene.backgroundType',
      'world.scene.sky',
      'world.scene.groundedSkybox',
      'world.scene.lightProbe',
      'world.renderer.outputColorSpace',
      'world.postProcessing',
      'world.postProcessing.ssr',
      'world.postProcessingPreview',
      'world.postProcessingExposure',
      'materials.reflective',
      'toolbar.reflectionProbe',
      'details.environment.reflectionProbe',
      'toolbar.planarReflector',
      'details.environment.planarReflector',
      'assetViewer.thumbSize',
      'assetViewer.editInMaterials',
      'assetViewer.generateMaterialIcon',
      'details.surface.material',
      'details.convex.convert',
      'details.extrude',
      'details.clipPick',
      'details.pivot.presets',
      'panel.tutorials',
      'panel.tutorials.tour',
      'panel.tutorials.tourSpeed',
      'panel.tutorials.tourLesson',
      'panel.outliner',
      'panel.details',
      'panel.layers',
      'panel.askChatgpt',
      'askChatgpt.toggle',
      'askChatgpt.panel',
      'askChatgpt.prompt',
      'askChatgpt.attach',
      'askChatgpt.copyImage',
      'askChatgpt.send',
      'askChatgpt.meter',
      'askChatgpt.browser',
      'askChatgpt.copy',
      'askChatgpt.clearThread',
      'askChatgpt.track',
      'askChatgpt.tracked',
      'askChatgpt.untrack',
      'askChatgpt.clearTracked',
      'askChatgpt.dock',
      'askChatgpt.float',
      'askChatgpt.history',
      'askChatgpt.resize',
      'settings.openai',
      'layers.row',
      'layers.visibility',
      'layers.lock',
      'layers.solo',
      'layers.rowAssign',
      'settings.dialog',
      'settings.camera',
      'settings.saveAsDefault',
      'settings.resetDefaults',
      'workspace.projectArt',
      'workspace.ai',
      'workspace.canvas',
      'canvas.toolbar.ai',
      'canvas.ai.generate',
      'canvas.ai.saveMeshes',
      'ai.section.library',
      'ai.section.generation',
      'projectArt.region.select',
      'projectArt.floatViewer',
      'projectArt.floatViewer.close',
      'projectArt.floatViewer.stage',
      'projectArt.floatViewer.resize',
      'projectArt.floatViewer.faceTexture',
      'projectArt.action.sendRegion',
      'projectArt.action.generateFaceTexture',
      'viewport.faceGenerateTexture',
      'viewport.faceGetMaterial',
      'viewport.faceAssignMaterial',
      'viewport.faceAssignSelectedMaterial',
      'viewport.faceNavigateCurrentMaterial',
      'viewport.faceGetUv',
      'viewport.faceAssignUv',
      'openart.promptTemplate',
      'openart.characterOptions',
      'openart.tiling',
      'openart.generate',
      'meshy.category',
      'meshy.pose',
      'meshy.includeObjects',
      'meshy.geometryResolution',
      'meshy.remesh',
      'meshy.pbrMaps',
      'meshy.materialMaps',
      'meshy.characterAge',
      'tripo.characterAge',
      'tripo.autoRig.spec',
      'animation.editorPane',
      'animation.transport',
      'animation.duplicate',
      'animation.saveAs',
      'animation.rename',
      'animation.loop',
      'animation.trimIn',
      'animation.trimOut',
      'animation.applyTrim',
      'animation.clearTrim',
      'animation.recommendLoop',
      'animation.smoothLoop',
      'animation.smoothLoopWindow',
      'animation.speedRate',
      'animation.speed',
      'animation.reverse',
      'animation.stripRoot',
      'animation.scrubMarks',
      'animation.loopSeam',
      'characters.showRig',
      'characters.showWeights',
      'characters.showWireframe',
      'characters.classicOrbit',
      'measuringRig.toggle',
      'openart.acceptToFace',
      'openart.createMaterial',
      'materials.pbrGenerator',
      'materials.pbrParams',
      'materials.pbrTiling',
      'materials.pbrPreview',
      'materials.pbrMaps',
      'materials.pbrApply',
      'materials.library.new',
      'materials.draft.save',
      'texture.apply',
      'texture.channel',
      'concept.area.new',
      'concept.generate',
      'creation.dragHandle',
      'menu.layouts',
      'menu.cascade',
    ];
    for (const id of required) {
      expect(content[id], id).toBeTruthy();
    }
  });

  it('every literal helpProps id and creationTools helpId has HELP_CONTENT', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { HELP_CONTENT: content } = await import('../ui/hoverHelp/helpContent.js');

    function walk(dir, acc = []) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!['node_modules', 'dist', 'coverage'].includes(entry.name)) walk(full, acc);
        } else if (/\.(jsx|js)$/.test(entry.name)) acc.push(full);
      }
      return acc;
    }

    const files = [
      ...walk(path.resolve('src/editor')),
      ...walk(path.resolve('src/ui')),
      ...walk(path.resolve('src/tutorials')),
    ];
    const used = new Set();
    const re = /helpProps\(\s*['"`]([^'"`]+)['"`]/g;
    const helpIdRe = /helpId\s*[:=]\s*['"`]([^'"`]+)['"`]/g;
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      let match;
      while ((match = re.exec(text))) used.add(match[1]);
      while ((match = helpIdRe.exec(text))) used.add(match[1]);
    }
    const missing = [...used].filter((id) => !content[id]).sort();
    expect(missing, `Missing HELP_CONTENT for: ${missing.join(', ')}`).toEqual([]);
  });

  it('does not claim stubbed features as working', () => {
    const blob = JSON.stringify(HELP_CONTENT);
    expect(blob.toLowerCase()).not.toContain('visual scripting');
    // Prefer “Asset Generation” / “AI-assisted” — not the stub phrase “ai generation”.
    expect(blob.toLowerCase()).not.toContain('ai generation');
  });

  it('documents AI Assets and Project Art workflows', () => {
    expect(getHelpEntry('workspace.projectArt')?.body?.toLowerCase()).toContain('bridge');
    expect(getHelpEntry('workspace.ai')?.body?.toLowerCase()).toContain('project art');
    expect(getHelpEntry('openart.tiling')?.body?.toLowerCase()).toContain('horizontal');
    expect(getHelpEntry('openart.generate')?.body?.toLowerCase()).toContain('spend');
    expect(getHelpEntry('openart.generate')?.body?.toLowerCase()).toMatch(/re-estimate/);
    expect(getHelpEntry('openart.promptTemplate')?.tips?.toLowerCase()).toMatch(/gothic|style-neutral|outdoor/);
    expect(getHelpEntry('openart.saveProjectArt')?.body?.toLowerCase()).toMatch(/project art/);
    expect(getHelpEntry('openart.saveProjectArt')?.body?.toLowerCase()).toMatch(/root|folder/);
    expect(getHelpEntry('projectArt.action.sendRegion')?.tips?.toLowerCase()).toContain('compose prompt');
    expect(getHelpEntry('projectArt.action.sendRegion')?.body?.toLowerCase()).toMatch(/crop/);
  });

  it('documents ElevenLabs Result Preview tools', () => {
    expect(getHelpEntry('ai.elevenlabs.waveform')?.title).toBe('Waveform');
    expect(getHelpEntry('ai.elevenlabs.applyTrim')?.body?.toLowerCase()).toMatch(/wav|trim/);
    expect(getHelpEntry('ai.elevenlabs.transcribe')?.body?.toLowerCase()).toMatch(/speech-to-text|transcrib/);
    expect(getHelpEntry('ai.elevenlabs.align')?.body?.toLowerCase()).toMatch(/align/);
    expect(getHelpEntry('ai.elevenlabs.fadeIn')?.title).toBe('Fade in');
    expect(getHelpEntry('ai.elevenlabs.resetRegion')?.title).toBe('Reset Region');
    expect(getHelpEntry('ai.elevenlabs.volume')?.body?.toLowerCase()).toMatch(/preview/);
    expect(getHelpEntry('panel.layers')?.tips?.toLowerCase()).toMatch(/level editor/);
  });
});

describe('keyboard shortcuts catalog', () => {
  it('documents live Viewport hotkeys including clip Enter/Esc', async () => {
    const {
      KEYBOARD_SHORTCUT_SECTIONS,
      KEYBOARD_SHORTCUTS_TEXT,
    } = await import('../ui/hoverHelp/keyboardShortcuts.js');
    const flat = KEYBOARD_SHORTCUT_SECTIONS.flatMap((s) => s.rows);
    expect(flat.some((r) => r.keys.includes('Enter') && /clip/i.test(r.action))).toBe(true);
    expect(flat.some((r) => r.keys.includes('Tab') && /surface/i.test(r.action))).toBe(true);
    expect(flat.some((r) => r.keys.includes('F'))).toBe(true);
    expect(KEYBOARD_SHORTCUT_SECTIONS.some((s) => s.id === 'projectArt')).toBe(true);
    expect(KEYBOARD_SHORTCUT_SECTIONS.some((s) => s.id === 'contentBrowser')).toBe(true);
    expect(KEYBOARD_SHORTCUT_SECTIONS.some((s) => s.id === 'outliner')).toBe(true);
    expect(KEYBOARD_SHORTCUT_SECTIONS.some((s) => s.id === 'editorHelpers')).toBe(true);
    expect(KEYBOARD_SHORTCUT_SECTIONS.some((s) => s.id === 'animation')).toBe(true);
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Shift+G');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Commit clip');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Project Art Library');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Content Browser');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('New Subfolder');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Scene Outliner');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Checklist');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Ask ChatGPT');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Save All');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Store camera bookmark');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Go to camera bookmark');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Play console');
    expect(KEYBOARD_SHORTCUTS_TEXT).toMatch(/\bfps\b/);
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Measure');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Lensflare → light');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Toggle lensflare preview');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('Animation Editor');
    expect(KEYBOARD_SHORTCUTS_TEXT).toContain('display Rig');
    expect(KEYBOARD_SHORTCUTS_TEXT).toMatch(/Shift.*MMB|MMB.*Pan/i);
    expect(flat.some((r) => r.keys.includes('Ctrl') && r.keys.includes('Shift') && r.keys.includes('S'))).toBe(true);
  });
});


describe('hover help positioning', () => {
  it('places below when there is room', () => {
    const pos = positionHoverHelp({
      anchor: { left: 100, top: 40, right: 160, bottom: 70, width: 60, height: 30 },
      panelWidth: 300,
      panelHeight: 120,
      layerWidth: 800,
      layerHeight: 600,
    });
    expect(pos.top).toBeGreaterThanOrEqual(70);
    expect(pos.left).toBeGreaterThanOrEqual(8);
    expect(pos.left + pos.width).toBeLessThanOrEqual(800 - 8);
  });

  it('flips above near the bottom edge', () => {
    const pos = positionHoverHelp({
      anchor: { left: 100, top: 520, right: 160, bottom: 550, width: 60, height: 30 },
      panelWidth: 300,
      panelHeight: 140,
      layerWidth: 800,
      layerHeight: 600,
    });
    expect(pos.top + 140).toBeLessThanOrEqual(520 + 8);
  });

  it('clamps horizontally at the right edge', () => {
    const pos = positionHoverHelp({
      anchor: { left: 750, top: 40, right: 790, bottom: 70, width: 40, height: 30 },
      panelWidth: 300,
      panelHeight: 120,
      layerWidth: 800,
      layerHeight: 600,
    });
    expect(pos.left + pos.width).toBeLessThanOrEqual(792);
  });
});

describe('helpProps', () => {
  it('emits data attributes for help wiring', () => {
    expect(helpProps('toolbar.select')).toEqual({
      'data-bb-help': 'toolbar.select',
      'data-bb-tutorial': 'toolbar.select',
    });
    expect(helpProps('toolbar.undo', 'Nothing to undo.', 'extra')).toEqual({
      'data-bb-help': 'toolbar.undo',
      'data-bb-tutorial': 'toolbar.undo',
      'data-bb-help-disabled': 'Nothing to undo.',
      'data-bb-help-meta': 'extra',
    });
  });

  it('tutorialProps keep Academy anchors without hover cards', () => {
    expect(tutorialProps('workspace.projectArt')).toEqual({
      'data-bb-tutorial': 'workspace.projectArt',
    });
    expect(tutorialProps('')).toEqual({});
  });

  it('workspace and floating panel shells use tutorialProps (no hover cards)', () => {
    const files = [
      'editor/projectArt/ProjectArtWorkspace.jsx',
      'editor/lensflare/LensflareWorkspace.jsx',
      'editor/aiAssets/AiAssetsWorkspace.jsx',
      'editor/characters/CharactersWorkspace.jsx',
      'editor/checklists/ChecklistPanel.jsx',
      'editor/askChatgpt/AskChatgptPanel.jsx',
      'editor/askChatgpt/AskComposer.jsx',
      'editor/layout/LayersPanel.jsx',
      'tutorials/TutorialsPanel.jsx',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
      expect(src).not.toMatch(/helpProps\('workspace\./);
      expect(src).not.toMatch(/helpProps\('panel\.(tutorials|layers)'\)/);
      expect(src).not.toMatch(/helpProps\('checklists\.panel'\)/);
      expect(src).not.toMatch(/helpProps\('askChatgpt\.panel'\)/);
    }
  });

  it('tabs, toolbars, and inspector shells stay quiet for hover help', () => {
    const nav = fs.readFileSync(path.join(SRC_DIR, 'editor/layout/WorkspaceNav.jsx'), 'utf8');
    expect(nav).toMatch(/tutorialProps\(workspaceTutorialId\(ws\.id\)\)/);
    expect(nav).not.toMatch(/helpProps\(workspace/);
    expect(nav).not.toMatch(/helpId:/);

    const creation = fs.readFileSync(path.join(SRC_DIR, 'editor/creation/CreationToolbar.jsx'), 'utf8');
    expect(creation).toContain('data-bb-tutorial="creation.toolbar"');
    expect(creation).not.toMatch(/helpProps\('creation\.toolbar'/);

    const textureEditor = fs.readFileSync(path.join(SRC_DIR, 'editor/assets/TextureEditor.jsx'), 'utf8');
    expect(textureEditor).toMatch(/tutorialProps\('details\.textureEditor'\)/);
    expect(textureEditor).toMatch(/className="bb-texture-editor"[\s\S]*tutorialProps\('details\.textureEditor'\)/);

    const textureInspector = fs.readFileSync(path.join(SRC_DIR, 'editor/assets/TextureInspector.jsx'), 'utf8');
    expect(textureInspector).toMatch(/tutorialProps\('texture\.inspector'\)/);
    expect(textureInspector).not.toMatch(/helpProps\('texture\.inspector'\)/);

    const wizard = fs.readFileSync(path.join(SRC_DIR, 'editor/aiAssets/EnvironmentWizardPanel.jsx'), 'utf8');
    expect(wizard).toMatch(/tutorialProps\(rootHelpId\)/);
    expect(wizard).not.toMatch(/helpProps\(rootHelpId\)/);

    const library = fs.readFileSync(path.join(SRC_DIR, 'editor/library/LibraryCategoryList.jsx'), 'utf8');
    expect(library).toMatch(/tutorialProps\(helpLibrary\)/);
    expect(library).toMatch(/tutorialProps\(helpCategory\)/);
    expect(library).not.toMatch(/bb-library-cat__category[\s\S]{0,200}helpProps\(helpCategory\)/);
    expect(library).not.toMatch(/helpProps\(helpLibrary\)/);
  });

  it('general section shells use tutorialProps (no hover cards)', () => {
    const cases = [
      ['editor/EditorSettingsDialog.jsx', /helpProps\('settings\.(dialog|appearance|camera|creationToolbar|openai)'\)/],
      ['editor/meshy/MeshyControls.jsx', /helpProps\('meshy\.(controls|settings)'\)/],
      ['editor/meshy/MeshyResults.jsx', /helpProps\('meshy\.results'\)/],
      ['editor/characters/CharactersInspectorPanel.jsx', /helpProps\('characters\.(inspector|rigCheck|settings|ragdoll)'\)/],
      ['editor/animation/AnimationInspectorPanel.jsx', /helpProps\('animation\.(inspector|textToMotion|clipDetails)'\)/],
      ['editor/details/RampDetailsSection.jsx', /helpProps\('details\.ramp'\)/],
      ['editor/details/StaticMeshDetailsSection.jsx', /helpProps\('details\.staticMesh(\.(collision|materials|lod|rendering))?'\)/],
      ['editor/materials/PbrGeneratorPanel.jsx', /helpProps\('materials\.(pbrGenerator|pbrParams)'\)/],
      ['editor/materials/PbrGeneratorControls.jsx', /helpProps\('materials\.(pbrGenerator|pbrParams)'\)/],
    ];
    for (const [rel, re] of cases) {
      const src = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
      expect(src, rel).not.toMatch(re);
    }
  });

  it('Content Browser folder rows use tutorialProps (no hover cards)', () => {
    const src = fs.readFileSync(path.join(SRC_DIR, 'editor/layout/ContentBrowser.jsx'), 'utf8');
    expect(src).toMatch(/tutorialProps\(category \? 'content\.folder\.category' : 'content\.folder'\)/);
    expect(src).not.toMatch(/helpProps\(category \?/);
    const outliner = fs.readFileSync(path.join(SRC_DIR, 'editor/layout/SceneOutliner.jsx'), 'utf8');
    expect(outliner).toMatch(/className=\{`bb-outliner-category[\s\S]*tutorialProps\('outliner\.category'\)/);
    expect(outliner).not.toMatch(/className=\{`bb-outliner-category[\s\S]*helpProps\('outliner\.category'\)/);
  });

  it('panel dropdown headers keep hover help', () => {
    const collapsible = fs.readFileSync(path.join(SRC_DIR, 'ui/Collapsible.jsx'), 'utf8');
    expect(collapsible).toMatch(/bb-collapse__head[\s\S]*helpProps\(headerHelpId\)/);
    expect(collapsible).not.toMatch(/className="bb-collapse"[\s\S]{0,80}helpProps/);
    expect(getHelpEntry('characters.identity')?.title).toBe('Character');
    expect(getHelpEntry('characters.controller')?.title).toBe('Controller');
    expect(getHelpEntry('lensflareEditor.el.glow')?.title).toBe('Flare element');
    expect(getHelpEntry('world.pp.bloom')?.title).toBe('Post-processing effect');

    const missing = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.jsx$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          const re = /storageKey="([^"]+)"/g;
          let match;
          while ((match = re.exec(text))) {
            if (!getHelpEntry(match[1])) missing.push(`${path.relative(SRC_DIR, full)}:${match[1]}`);
          }
        }
      }
    };
    walk(path.join(SRC_DIR, 'editor'));
    for (const id of [
      'details.asset.texture.sampling',
      'details.asset.texture.transform',
      'textureEditor.sampling',
      'textureEditor.transform',
      'lensflareEditor.el.glow',
      'world.pp.bloom',
      'world.pp.cat.rendering',
      'aiAuthoring.materials',
    ]) {
      if (!getHelpEntry(id)) missing.push(`dynamic:${id}`);
    }
    expect(missing, `Missing panel dropdown help for: ${missing.join(', ')}`).toEqual([]);
  });
});
