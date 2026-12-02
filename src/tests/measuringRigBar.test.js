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
  setShowCameraViewVisible,
  setShowSkyRigVisible,
  setShowShadowVisible,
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
    setShowSkyRigVisible(false);
    setShowShadowVisible(false);
    setShowCameraViewVisible(false);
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

  it('Sky / ground starts off and is one shared flag', () => {
    expect(getMeasuringRigState().showSkyRig).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showSkyRig));
    setShowSkyRigVisible(true);
    setShowSkyRigVisible(true);
    expect(getMeasuringRigState().showSkyRig).toBe(true);
    expect(seen).toEqual([true]);
    stop();
  });

  it('Shadow starts off, is one shared flag, and drives both previews', () => {
    expect(getMeasuringRigState().showShadow).toBe(false);
    const seen = [];
    const stop = subscribeMeasuringRig((s) => seen.push(s.showShadow));
    setShowShadowVisible(true);
    setShowShadowVisible(true);
    expect(getMeasuringRigState().showShadow).toBe(true);
    expect(seen).toEqual([true]);
    stop();

    expect(readSrc('editor/layout/MeasuringRigBar.jsx')).toContain('<span>Shadow</span>');
    for (const rel of ['editor/characters/CharactersWorkspace.jsx', 'editor/animation/AnimationWorkspace.jsx']) {
      expect(readSrc(rel), rel).toContain('castShadows={measuringRig.showShadow}');
    }
  });

  it('shows the bar on Characters, Animation, and Meshy', () => {
    expect(previewOverlayBarVisible('characters', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('animation', 'openart')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'meshy')).toBe(true);
    expect(previewOverlayBarVisible('ai', 'openart')).toBe(false);
    expect(previewOverlayBarVisible('level', 'meshy')).toBe(false);
    expect(measuringRigBarVisible('characters', 'meshy')).toBe(true);
    expect(measuringRigBarVisible('animation', 'openart')).toBe(true);
    expect(measuringRigBarVisible('ai', 'meshy')).toBe(true);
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
    expect(bar).toContain('Sky / ground');
    expect(bar).toContain('characters.skyRig');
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
      expect(src, rel).toContain('showSkyRig={measuringRig.showSkyRig}');
    }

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
    expect(entry?.body).toMatch(/1\.6/);
    const showRig = getHelpEntry('characters.showRig');
    expect(showRig?.body).toMatch(/Characters/);
    expect(showRig?.body).toMatch(/Animation/);
    expect(showRig?.body).toMatch(/Meshy/);
  });
});
