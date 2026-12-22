import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import {
  getMeasuringRigState,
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
    const sets = readSrc('editor/viewport/viewportShowSets.js');
    const menu = readSrc('editor/viewport/ViewportShowMenu.jsx');
    expect(sets).toContain("label: 'Orbit'");
    expect(menu).toContain('setClassicOrbitVisible');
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

  it('Sky Show row is the shared sky-on flag, not the old Sky / ground rig', () => {
    const menu = readSrc('editor/viewport/ViewportShowMenu.jsx');
    const sets = readSrc('editor/viewport/viewportShowSets.js');
    expect(sets).toContain("label: 'Sky'");
    expect(sets).not.toContain('Sky / ground');
    expect(menu).toContain('setPreviewSkyPrefs');
    expect(menu).toContain('skyPrefs.skyOn');
    expect(sets).not.toContain('<span>Shadow</span>');
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).not.toContain('<span>Sky</span>');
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

  it('shows the authoring bar on Characters and Animation, not on AI mesh results', () => {
    expect(previewOverlayBarVisible('characters', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('animation', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'meshy')).toBe(false);
    expect(previewOverlayBarVisible('ai', 'tripo')).toBe(false);
    expect(previewOverlayBarVisible('ai', 'tripo-studio')).toBe(false);
    expect(previewOverlayBarVisible('ai', 'openart')).toBe(false);
    expect(previewOverlayBarVisible('level', 'meshy')).toBe(false);
    expect(previewOverlayBarVisible('level', 'openart', { charactersEditor: true })).toBe(true);
    expect(previewOverlayBarVisible('level', 'openart', { animationEditor: true })).toBe(true);
    expect(previewOverlayBarVisible('level', 'openart', { charactersEditor: false })).toBe(false);
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).not.toContain('Measuring rig');
    expect(bar).not.toContain('setMeasuringRigVisible');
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

  it('Wireframe store flag remains unused by the display View chip', () => {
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

  it('Animation bar keeps World/Local when Level is hidden (no overlay checkboxes)', () => {
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).toContain("layout.workspace === 'animation'");
    expect(bar).not.toContain('<span>Show Weights</span>');
    expect(bar).not.toContain('setShowWeightsVisible');
    expect(bar).not.toContain('<span>Wireframe</span>');
    expect(bar).not.toContain('setShowWireframeVisible');
    expect(bar).not.toContain('<span>Show Grid</span>');
    expect(bar).not.toContain('<span>Show Rig</span>');
    expect(bar).not.toContain('<span>Plant feet</span>');
    expect(bar).not.toContain('setPlantFeetVisible');
    expect(bar).not.toContain('<span>Sky</span>');
    expect(bar).toContain('GizmoSpaceButtons');
    expect(bar).toContain("layout.workspace !== 'level'");
    expect(bar).not.toContain('Measuring rig');
    expect(bar).toContain('showGizmoSpace');
  });

  it('AI Assets hides the overlay bar (chips live on the display)', () => {
    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).not.toContain("layout.workspace === 'ai'");
    expect(bar).toContain('showGridSnap = isCharacters');
    expect(bar).toContain('showGizmoSpace');
    expect(bar).toContain('{showGridSnap && (');
    expect(bar).toContain('{showGizmoSpace && (');
    expect(bar).not.toContain('gridOnly=');
  });

  it('mounts one bar under the menu and wires previews to Show rows', () => {
    const shell = readSrc('editor/layout/EditorShell.jsx');
    const menuAt = shell.indexOf('<AppMenuBar />');
    const navAt = shell.indexOf('<WorkspaceNav />');
    const barAt = shell.indexOf('<MeasuringRigBar />');
    expect(menuAt).toBeGreaterThan(-1);
    expect(barAt).toBeGreaterThan(navAt);
    expect(navAt).toBeGreaterThan(menuAt);

    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).not.toContain('Show Rig');
    expect(bar).not.toContain('characters.showRig');
    expect(bar).not.toContain('Show Weights');
    expect(bar).not.toContain('Wireframe');
    expect(bar).not.toContain('<span>Sky</span>');
    expect(bar).not.toContain('Camera view');
    expect(bar).not.toContain('Measuring rig');
    expect(bar).toContain('previewOverlayBarVisible');
    expect(bar).toContain('PreviewGridSettings');
    expect(bar).toContain('GizmoSpaceButtons');
    expect(bar).toContain('ControllersToolbarSelect');
    expect(bar).toContain("layout.workspace === 'characters'");

    const sets = readSrc('editor/viewport/viewportShowSets.js');
    expect(sets).toContain('characters.showRig');
    expect(sets).toContain('characters.showWeights');
    expect(sets).toContain('characters.skyRig');
    expect(sets).toContain('characters.cameraView');
    expect(sets).toContain('characters.classicOrbit');
    expect(readSrc('editor/viewport/ViewportShowMenu.jsx')).toContain('characters.showGrid');
    const chrome = readSrc('editor/viewport/ViewportPaneChrome.jsx');
    expect(chrome).not.toContain('PreviewOverlayChips');

    const characters = readSrc('editor/characters/CharactersWorkspace.jsx');
    expect(characters).not.toMatch(/leftTab/);
    expect(characters).toContain('listSkeletalCharacterChoices');
    expect(characters).toContain('PawnHierarchyPanel');
    expect(characters).not.toContain('LibraryCategoryList');
    expect(characters).toContain('previewChips="characters"');
    expect(characters).not.toContain("measuringRig.showWireframe ? 'wireframe'");

    const animation = readSrc('editor/animation/AnimationWorkspace.jsx');
    expect(animation).toContain('previewChips="animation"');
    expect(animation).not.toContain("measuringRig.showWireframe ? 'wireframe'");

    const pawn = readSrc('editor/characters/DefaultPawnCylinderPreview.jsx');
    expect(pawn).toContain('previewChips="characters"');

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
    }
    expect(readSrc('editor/meshy/MeshyResults.jsx')).not.toContain('showWeights={measuringRig.showWeights}');
    expect(readSrc('editor/meshy/MeshyResults.jsx')).not.toContain('showWireframe');
    expect(readSrc('editor/meshy/MeshyResults.jsx')).toContain('showChrome={false}');
    expect(readSrc('editor/meshy/MeshyResults.jsx')).toContain('previewChips="meshy"');
    expect(readSrc('editor/tripo/TripoResults.jsx')).toContain('showChrome={false}');
    expect(readSrc('editor/tripoMcp/TripoMcpResults.jsx')).toContain('showChrome={false}');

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
    expect(preview).toContain('previewChips={previewChips}');
  });

  it('documents the shared ruler', () => {
    const entry = getHelpEntry('measuringRig.toggle');
    expect(entry?.title).toBe('Measuring rig');
    expect(entry?.body).toMatch(/Avatars/);
    expect(entry?.body).toMatch(/Motion Shop/);
    expect(entry?.body).toMatch(/Meshy/);
    expect(entry?.body).toMatch(/eye lines/i);
    expect(entry?.body).toMatch(/Show → Measuring/i);
    expect(entry?.body).toMatch(/every 3D display/i);
    const showRig = getHelpEntry('characters.showRig');
    expect(showRig?.body).toMatch(/Avatars/);
    expect(showRig?.body).toMatch(/Motion Shop/);
    expect(showRig?.body).toMatch(/Meshy/);
    const showWeights = getHelpEntry('characters.showWeights');
    expect(showWeights?.title).toBe('Show Weights');
    expect(showWeights?.body).toMatch(/Avatars/);
    expect(showWeights?.body).toMatch(/Motion Shop/);
    const showWireframe = getHelpEntry('characters.showWireframe');
    expect(showWireframe?.title).toBe('Wireframe');
    expect(showWireframe?.body).toMatch(/Avatars/);
    expect(showWireframe?.body).toMatch(/Motion Shop/);
    const showGrid = getHelpEntry('characters.showGrid');
    expect(showGrid?.title).toBe('Show Grid');
    expect(showGrid?.body).toMatch(/Motion Shop/);
    const classicOrbit = getHelpEntry('characters.classicOrbit');
    expect(classicOrbit?.title).toBe('Orbit');
    expect(classicOrbit?.body).toMatch(/Classic preview orbit/);
    expect(classicOrbit?.body).toMatch(/Level-like/);
  });
});
