/**
 * Face Generate Texture — session intent + apply bridge.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  __testResetFaceTextureIntent,
  applyFaceTextureMaterial,
  beginFaceGenerateTexture,
  clearFaceTextureIntent,
  getFaceTextureIntent,
  setFaceTextureAssignHandler,
  setFaceTextureIntent,
  subscribeFaceTextureIntent,
} from '../editor/projectArt/faceTextureIntent.js';
import {
  __testResetProjectArtFloat,
  closeProjectArtFloat,
  openProjectArtFloat,
} from '../editor/projectArt/projectArtFloatStore.js';
import {
  setEditorWorkspaceHandler,
} from '../editor/layout/editorWorkspaceBridge.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('faceTextureIntent store', () => {
  beforeEach(() => {
    __testResetFaceTextureIntent();
    __testResetProjectArtFloat();
    setEditorWorkspaceHandler(null);
  });

  it('sets, clears, and notifies subscribers', () => {
    const seen = [];
    const unsub = subscribeFaceTextureIntent((v) => { seen.push(v); });
    setFaceTextureIntent({ actorId: 'a1', surfaceId: 'px' });
    expect(getFaceTextureIntent()).toEqual({ actorId: 'a1', surfaceId: 'px' });
    clearFaceTextureIntent();
    expect(getFaceTextureIntent()).toBeNull();
    expect(seen.some((v) => v?.surfaceId === 'px')).toBe(true);
    expect(seen.some((v) => v == null)).toBe(true);
    unsub();
  });

  it('rejects incomplete targets', () => {
    expect(setFaceTextureIntent({ actorId: 'a1' })).toBeNull();
    expect(setFaceTextureIntent({})).toBeNull();
  });

  it('applyFaceTextureMaterial assigns then clears intent', () => {
    const calls = [];
    setFaceTextureAssignHandler((materialId, target) => {
      calls.push({ materialId, target });
      return true;
    });
    setFaceTextureIntent({ actorId: 'brush_1', surfaceId: 'pz' });
    const res = applyFaceTextureMaterial('mat_stone');
    expect(res.ok).toBe(true);
    expect(calls).toEqual([{
      materialId: 'mat_stone',
      target: { actorId: 'brush_1', surfaceId: 'pz' },
    }]);
    expect(getFaceTextureIntent()).toBeNull();
  });

  it('apply fails without handler or intent', () => {
    expect(applyFaceTextureMaterial('mat_x').ok).toBe(false);
    setFaceTextureIntent({ actorId: 'a', surfaceId: 's' });
    expect(applyFaceTextureMaterial('mat_x').reason).toBe('no-handler');
  });

  it('beginFaceGenerateTexture goes to Level when float has art', () => {
    const workspaces = [];
    setEditorWorkspaceHandler((id) => { workspaces.push(id); });
    openProjectArtFloat({
      id: 'art_1',
      title: 'Wall',
      relativePath: 'wall.png',
    });
    const res = beginFaceGenerateTexture({ actorId: 'a1', surfaceId: 'px' });
    expect(res).toEqual({ ok: true, needsArtPick: false });
    expect(getFaceTextureIntent()?.surfaceId).toBe('px');
    expect(workspaces).toContain('level');
  });

  it('beginFaceGenerateTexture goes to Project Art when float closed', () => {
    const workspaces = [];
    setEditorWorkspaceHandler((id) => { workspaces.push(id); });
    closeProjectArtFloat();
    const res = beginFaceGenerateTexture({ actorId: 'a1', surfaceId: 'py' });
    expect(res).toEqual({ ok: true, needsArtPick: true });
    expect(workspaces).toContain('projectArt');
  });
});

describe('face Generate Texture wiring (source)', () => {
  it('Viewport menu, float Generate, and Accept to Face are wired', () => {
    // The viewport right-click menu moved out of Viewport.jsx into viewportContextMenu.js.
    const viewport = readSrc('editor/viewport/viewportContextMenu.js');
    const menu = readSrc('editor/viewport/faceTextureMenuItems.js');
    const float = readSrc('editor/projectArt/ProjectArtFloatViewer.jsx');
    const results = readSrc('editor/openart/OpenArtResults.jsx');
    // Play lives in provider/usePlayControl.js (moved out of EditorContext.jsx), which clears the intent.
    const editor = readSrc('editor/EditorContext.jsx') + readSrc('editor/provider/usePlayControl.js');

    expect(viewport).toContain('buildFaceTextureMenuItems');
    expect(menu).toContain('Generate Texture…');
    expect(menu).toContain('beginFaceGenerateTexture');
    expect(float).toContain('generateFaceTextureFromRegion');
    expect(float).toContain('Generating for face');
    expect(float).toContain('Generate Texture');
    expect(results).toContain('Accept to Face');
    expect(results).toContain('applyFaceTextureMaterial');
    expect(editor).toContain('setFaceTextureAssignHandler');
    expect(editor).toContain('clearFaceTextureIntent');
  });

  it('generateFaceTextureFromRegion opens OpenArt (AI Assets) after handoff', () => {
    const src = readSrc('editor/projectArt/faceTextureIntent.js');
    expect(src).toContain('sendRegionToGeneration');
    expect(src).toContain("requestEditorWorkspace('ai')");
    expect(src).toMatch(/generateFaceTextureFromRegion[\s\S]*requestEditorWorkspace\('ai'\)/);
  });
});
