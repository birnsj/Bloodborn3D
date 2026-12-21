import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import {
  getMeasuringRigState,
  measuringRigBarVisible,
  previewOverlayBarVisible,
  setMeasuringRigVisible,
  setShowRigVisible,
  setShowWeightsVisible,
  setShowWireframeVisible,
  setShowGridVisible,
  setPlantFeetVisible,
  setPlantLeftVisible,
  setPlantFeetBlend,
  setPlantHandsBlend,
  setLookAtBlend,
  setPlantFloorOffset,
  setPlantHandsVisible,
  setLookAtVisible,
  getPreviewIkProps,
  setShowCameraViewVisible,
  setClassicOrbitVisible,
  subscribeMeasuringRig,
} from '../editor/layout/measuringRigStore.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

describe('measuring rig bar', () => {
  afterEach(() => {
    setMeasuringRigVisible(false);
    setShowRigVisible(true);
    setShowWeightsVisible(false);
    setShowWireframeVisible(false);
    setShowGridVisible(true);
    setPlantFeetVisible(false);
    setPlantLeftVisible(true);
    setPlantFeetBlend(1);
    setPlantHandsBlend(1);
    setLookAtBlend(1);
    setPlantFloorOffset(0);
    setPlantHandsVisible(false);
    setLookAtVisible(false);
    setShowCameraViewVisible(false);
    setClassicOrbitVisible(false);
  });

  it('Orbit (classic) starts off and is one shared flag', () => {
    expect(getMeasuringRigState().classicOrbit).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.classicOrbit));
    setClassicOrbitVisible(true);
    setClassicOrbitVisible(true);
    expect(getMeasuringRigState().classicOrbit).toBe(true);
    expect(seen).toEqual([true]);
    stop();
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain('<span>Orbit</span>');
    expect(bar).toContain('setClassicOrbitVisible');
  });

  it('starts off and keeps one shared flag', () => {
    expect(getMeasuringRigState().show).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.show));
    setMeasuringRigVisible(true);
    setMeasuringRigVisible(true);
    expect(getMeasuringRigState().show).toBe(true);
    expect(seen).toEqual([true]);
    stop();
  });

  it('Show Rig starts on and is one shared flag', () => {
    expect(getMeasuringRigState().showRig).toBe(true);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showRig));
    setShowRigVisible(false);
    setShowRigVisible(false);
    expect(getMeasuringRigState().showRig).toBe(false);
    expect(getMeasuringRigState().show).toBe(false);
    expect(seen).toEqual([false]);
    stop();
  });

  it('Sky checkbox is the shared sky-on flag, not the old Sky / ground rig', () => {
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain('<span>Sky</span>');
    expect(bar).not.toContain('Sky / ground');
    expect(bar).toContain('setPreviewSkyPrefs');
    expect(bar).toContain('skyPrefs.skyOn');
    expect(bar).not.toContain('<span>Shadow</span>');
  });

  it('previews always cast shadows and do not read the old shadow checkbox', () => {
    const store = readSrc('editor/layout/measuringRigStore.js');
    expect(store).not.toContain('showShadow');
    expect(store).not.toContain('setShowShadowVisible');

    for (const rel of [
      'editor/meshy/MeshyModelPreview.jsx',
      'editor/characters/DefaultPawnCylinderPreview.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('renderer.shadowMap.enabled = true');
      expect(src, rel).toContain('setGroundReceivesShadow(true)');
      expect(src, rel).not.toContain('measuringRig.showShadow');
      expect(src, rel).not.toMatch(/castShadows\s*=/);
    }
    for (const rel of ['editor/characters/CharactersWorkspace.jsx', 'editor/animation/AnimationWorkspace.jsx']) {
      expect(readSrc(rel), rel).not.toContain('castShadows=');
      expect(readSrc(rel), rel).not.toContain('measuringRig.showShadow');
    }
  });

  it('shows the bar on Characters, Animation, and Meshy', () => {
    expect(previewOverlayBarVisible('characters', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('animation', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'meshy')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'tripo')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'tripo-studio')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'openart')).toBe(false);
    expect(previewOverlayBarVisible('level', 'meshy')).toBe(false);
    expect(previewOverlayBarVisible('level', 'openart', { charactersEditor: true })).toBe(true);
    expect(previewOverlayBarVisible('level', 'openart', { animationEditor: true })).toBe(true);
    expect(previewOverlayBarVisible('level', 'openart', { charactersEditor: false })).toBe(false);
    expect(measuringRigBarVisible('characters', 'meshy')).toBe(true);
    expect(measuringRigBarVisible('animation', 'openart')).toBe(true);
    expect(measuringRigBarVisible('ai', 'meshy')).toBe(true);
    expect(measuringRigBarVisible('ai', 'tripo')).toBe(true);
    expect(measuringRigBarVisible('ai', 'tripo-studio')).toBe(true);
  });

  it('Show Grid starts on and is one shared flag', () => {
    expect(getMeasuringRigState().showGrid).toBe(true);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showGrid));
    setShowGridVisible(false);
    setShowGridVisible(false);
    expect(getMeasuringRigState().showGrid).toBe(false);
    expect(seen).toEqual([false]);
    stop();
  });

  it('Show Weights starts off and is one shared flag', () => {
    expect(getMeasuringRigState().showWeights).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showWeights));
    setShowWeightsVisible(true);
    setShowWeightsVisible(true);
    expect(getMeasuringRigState().showWeights).toBe(true);
    expect(seen).toEqual([true]);
    stop();
  });

  it('Wireframe starts off and is one shared flag', () => {
    expect(getMeasuringRigState().showWireframe).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showWireframe));
    setShowWireframeVisible(true);
    setShowWireframeVisible(true);
    expect(getMeasuringRigState().showWireframe).toBe(true);
    expect(seen).toEqual([true]);
    stop();
  });

  it('Plant feet starts off and is one shared flag', () => {
    expect(getMeasuringRigState().plantFeet).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.plantFeet));
    setPlantFeetVisible(true);
    setPlantFeetVisible(true);
    expect(getMeasuringRigState().plantFeet).toBe(true);
    expect(seen).toEqual([true]);
    stop();
    setPlantFeetVisible(false);
  });

  it('Preview IK defaults: L/R on, blends 1, offset 0, hands/look-at off', () => {
    const s = getMeasuringRigState();
    expect(s.plantLeft).toBe(true);
    expect(s.plantRight).toBe(true);
    expect(s.plantFeetBlend).toBe(1);
    expect(s.plantHandsBlend).toBe(1);
    expect(s.lookAtBlend).toBe(1);
    expect(s.plantFloorOffset).toBe(0);
    expect(s.plantHands).toBe(false);
    expect(s.lookAt).toBe(false);
    setPlantFeetBlend(0.5);
    setPlantHandsBlend(0.25);
    setLookAtBlend(0.75);
    setPlantFloorOffset(0.1);
    setPlantHandsVisible(true);
    setLookAtVisible(true);
    setPlantLeftVisible(false);
    const props = getPreviewIkProps();
    expect(props.plantFeetBlend).toBe(0.5);
    expect(props.plantHandsBlend).toBe(0.25);
    expect(props.lookAtBlend).toBe(0.75);
    expect(props.plantFloorOffset).toBe(0.1);
    expect(props.plantHands).toBe(true);
    expect(props.lookAt).toBe(true);
    expect(props.plantLeft).toBe(false);
  });

  it('Animation bar is Show Rig + Show Weights + Wireframe + Show Grid + World/Local + Measuring rig (no Plant feet / Sky / Snap)', () => {
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain("layout.workspace === 'animation'");
    expect(bar).toContain('<span>Show Weights</span>');
    expect(bar).toContain('setShowWeightsVisible');
    expect(bar).toContain('characters.showWeights');
    expect(bar).toContain('<span>Wireframe</span>');
    expect(bar).toContain('setShowWireframeVisible');
    expect(bar).toContain('characters.showWireframe');
    expect(bar).toContain('showWeightsToggle');
    expect(bar).toContain('<span>Show Grid</span>');
    expect(bar).toContain('setShowGridVisible');
    expect(bar).toContain('characters.showGrid');
    expect(bar).not.toContain('<span>Plant feet</span>');
    expect(bar).not.toContain('setPlantFeetVisible');
    expect(bar).toContain('{!isAnimation && (');
    expect(bar).toContain('<span>Sky</span>');
    expect(bar).toContain('GizmoSpaceButtons');
    // World/Local is not gated behind !isAnimation (same shared space as Level).
    expect(bar).toMatch(/<GizmoSpaceButtons[\s\S]*?\/>/);
    expect(bar).not.toMatch(/\{!isAnimation && \(\s*<GizmoSpaceButtons/);
    expect(bar).toContain('Measuring rig');
    expect(bar).toContain('showGizmoSpace');
  });

  it('AI Assets bar hides Grid / Snap / World-Local (no transform gizmo)', () => {
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain("layout.workspace === 'ai'");
    expect(bar).toContain('showGridSnap = !isAnimation && !isAi');
    expect(bar).toContain('showGizmoSpace = !isAi');
    expect(bar).toContain('{showGridSnap && (');
    expect(bar).toContain('{showGizmoSpace && (');
    expect(bar).not.toContain('gridOnly=');
  });

  it('mounts one bar under the menu and wires both previews to that flag', () => {
    const shell = readSrc('editor/layout/EditorShell.jsx');
    const menuAt = shell.indexOf('<AppMenuBar />');
    const navAt = shell.indexOf('<WorkspaceNav />');
    const barAt = shell.indexOf('<MeasuringRigBar />');
    expect(menuAt).toBeGreaterThan(-1);
    expect(barAt).toBeGreaterThan(navAt);
    expect(navAt).toBeGreaterThan(menuAt);

    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain('Show Rig');
    expect(bar).toContain('characters.showRig');
    expect(bar).toContain('Show Weights');
    expect(bar).toContain('characters.showWeights');
    expect(bar).toContain('Wireframe');
    expect(bar).toContain('characters.showWireframe');
    expect(bar).toContain('<span>Sky</span>');
    expect(bar).toContain('characters.skyRig');
    expect(bar).not.toContain('Sky / ground');
    expect(bar).not.toContain('<span>Shadow</span>');
    expect(bar).toContain('Camera view');
    expect(bar).toContain('characters.cameraView');
    expect(bar).toContain('Measuring rig');
    expect(bar).toContain('previewOverlayBarVisible');
    expect(bar).toContain('PreviewGridSettings');
    expect(bar).toContain('GizmoSpaceButtons');
    expect(bar).toContain('ControllersToolbarSelect');
    expect(bar).toContain("layout.workspace === 'characters'");

    const characters = readSrc('editor/characters/CharactersWorkspace.jsx');
    expect(characters).not.toMatch(/leftTab/);
    expect(characters).toContain('listSkeletalCharacterChoices');
    expect(characters).toContain('PawnHierarchyPanel');
    expect(characters).not.toContain('LibraryCategoryList');

    const levelBar = readSrc('editor/layout/LevelToolBar.jsx');
    expect(levelBar).toContain('GizmoSpaceButtons');
    expect(levelBar).not.toMatch(/>\s*World\s*</);
    expect(levelBar).not.toMatch(/>\s*Local\s*</);

    const icons = readSrc('ui/icons.jsx');
    expect(icons).toContain('IconGizmoWorld');
    expect(icons).toContain('IconGizmoLocal');

    for (const rel of [
      'editor/characters/CharactersWorkspace.jsx',
      'editor/animation/AnimationWorkspace.jsx',
      'editor/meshy/MeshyResults.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('enableRigOverlay');
      expect(src, rel).toContain('showRig={measuringRig.showRig}');
      expect(src, rel).not.toContain('showSkyRig={measuringRig.showSkyRig}');
    }

    for (const rel of [
      'editor/characters/CharactersWorkspace.jsx',
      'editor/animation/AnimationWorkspace.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('showWeights={measuringRig.showWeights}');
      expect(src, rel).toContain('getPreviewIkProps(measuringRig)');
      expect(src, rel).toContain("measuringRig.showWireframe ? 'wireframe'");
    }
    expect(readSrc('editor/meshy/MeshyResults.jsx')).not.toContain('showWeights={measuringRig.showWeights}');
    expect(readSrc('editor/meshy/MeshyResults.jsx')).not.toContain('showWireframe');

    for (const rel of [
      'editor/characters/CharactersWorkspace.jsx',
      'editor/animation/AnimationWorkspace.jsx',
      'editor/meshy/MeshyResults.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('enableScaleMarks');
      expect(src, rel).toContain('scaleMarksChrome={false}');
      expect(src, rel).toContain('showScaleMarks={measuringRig.show}');
    }

    const preview = readSrc('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('enableScaleMarks && scaleMarksChrome');
  });

  it('documents the shared ruler', () => {
    const entry = getHelpEntry('measuringRig.toggle');
    expect(entry?.title).toBe('Measuring rig');
    expect(entry?.body).toMatch(/Characters/);
    expect(entry?.body).toMatch(/Animation/);
    expect(entry?.body).toMatch(/Meshy/);
    expect(entry?.body).toMatch(/eye lines/i);
    expect(entry?.body).toMatch(/Show Rig, Show Weights, Wireframe, Show Grid, and Measuring rig/);
    const showRig = getHelpEntry('characters.showRig');
    expect(showRig?.body).toMatch(/Characters/);
    expect(showRig?.body).toMatch(/Animation/);
    expect(showRig?.body).toMatch(/Meshy/);
    const showWeights = getHelpEntry('characters.showWeights');
    expect(showWeights?.title).toBe('Show Weights');
    expect(showWeights?.body).toMatch(/Characters/);
    expect(showWeights?.body).toMatch(/Animation/);
    const showWireframe = getHelpEntry('characters.showWireframe');
    expect(showWireframe?.title).toBe('Wireframe');
    expect(showWireframe?.body).toMatch(/Characters/);
    expect(showWireframe?.body).toMatch(/Animation/);
    const showGrid = getHelpEntry('characters.showGrid');
    expect(showGrid?.title).toBe('Show Grid');
    expect(showGrid?.body).toMatch(/Animation/);
    const classicOrbit = getHelpEntry('characters.classicOrbit');
    expect(classicOrbit?.title).toBe('Orbit');
    expect(classicOrbit?.body).toMatch(/Classic preview orbit/);
    expect(classicOrbit?.body).toMatch(/Level-like/);
  });
});
