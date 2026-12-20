import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SAVE_AS_LABEL,
  defaultSaveAsName,
  promptSaveAsName,
  saveAsPayload,
} from '../editor/saveAs.js';

const saveTimelineToProject = vi.fn();
vi.mock('../io/videoToolsClient.js', () => ({
  cancelTimelineRenderJob: vi.fn(),
  fetchTimelineRenderJob: vi.fn(),
  loadTimelineAsset: vi.fn(),
  saveTimelineToProject: (...args) => saveTimelineToProject(...args),
  startTimelineRenderJob: vi.fn(),
}));

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(srcDir, rel), 'utf8');

describe('Save As helper', () => {
  it('uses one label everywhere', () => {
    expect(SAVE_AS_LABEL).toBe('Save As…');
  });

  it('offers the current name with Copy, or the kind when unnamed', () => {
    expect(defaultSaveAsName('Rusty Metal', 'Material')).toBe('Rusty Metal Copy');
    expect(defaultSaveAsName('  ', 'Lensflare')).toBe('Lensflare Copy');
  });

  it('asks with a kind-specific title and returns the trimmed name', async () => {
    const prompt = vi.fn(async () => '  Night Sky  ');
    const name = await promptSaveAsName(prompt, { kindLabel: 'Skybox', currentName: 'Day Sky' });
    expect(name).toBe('Night Sky');
    expect(prompt).toHaveBeenCalledWith('Skybox name', expect.objectContaining({
      title: 'Save Skybox As',
      initialValue: 'Day Sky Copy',
      confirmLabel: 'Save',
    }));
  });

  it('returns null when cancelled or left empty', async () => {
    expect(await promptSaveAsName(async () => null, { kindLabel: 'Texture' })).toBeNull();
    expect(await promptSaveAsName(async () => '   ', { kindLabel: 'Texture' })).toBeNull();
  });

  it('builds a create payload without identity, timestamps or the old preview', () => {
    const payload = saveAsPayload({
      id: 'mat_a',
      name: 'Old',
      createdAt: 1,
      updatedAt: 2,
      previewPath: 'Materials/previews/mat_a.png',
      parentId: 'mat_parent',
      overrides: { roughness: 0.2 },
      baseColor: '#ffffff',
    }, 'New');
    expect(payload).toEqual({
      name: 'New',
      parentId: 'mat_parent',
      overrides: { roughness: 0.2 },
      baseColor: '#ffffff',
    });
    expect(saveAsPayload(null, 'x')).toBeNull();
  });
});

describe('Save As buttons sit right after Save', () => {
  const editors = [
    ['Material Editor', 'editor/materials/MaterialEditorDockPanel.jsx', "{saving ? 'Saving…' : 'Save'}"],
    ['Particle Editor', 'editor/particles/ParticleEditorDockPanel.jsx', "{saving ? 'Saving…' : 'Save'}"],
    ['Lensflare Editor', 'editor/lensflare/LensflareWorkspace.jsx', "{saving ? 'Saving…' : 'Save'}"],
    ['Sky Works Library', 'editor/skybox/SkyboxWorkspace.jsx', "{saving ? 'Saving…' : 'Save'}"],
    ['Texture Editor', 'editor/assets/TextureEditor.jsx', "{busy ? 'Saving…' : 'Save'}"],
    ['Movie Works', 'editor/videoEditor/SequenceBar.jsx', "helpProps('videoEditor.save')"],
    ['Canvas', 'editor/canvas/CanvasToolbar.jsx', 'saveCanvas({ refreshRegistry })'],
    ['Level toolbar', 'editor/layout/LevelToolBar.jsx', '<IconSave />'],
    ['Details material', 'editor/details/MaterialDefinitionEditor.jsx', "{saving ? 'Saving…' : 'Save'}"],
  ];

  for (const [label, rel, saveMarker] of editors) {
    it(`${label} has Save As… after Save`, () => {
      const src = readSrc(rel);
      const saveAt = src.indexOf(saveMarker);
      expect(saveAt, `${rel} Save button`).toBeGreaterThan(-1);
      const saveAsAt = src.indexOf('SAVE_AS_LABEL', saveAt);
      expect(saveAsAt, `${rel} Save As button`).toBeGreaterThan(saveAt);
      // No other button between Save and Save As.
      const between = src.slice(saveAt, saveAsAt);
      expect((between.match(/<button/g) || []).length, `${rel} buttons between Save and Save As`).toBeLessThanOrEqual(1);
    });
  }

  it('Details material Save As assigns the new material to the selected actor', () => {
    const section = readSrc('editor/details/BrushMaterialDetailsSection.jsx');
    expect(section).toContain('onSavedAs={(id) => updateMat({ materialId: id })}');
    expect(readSrc('editor/details/MaterialDefinitionEditor.jsx')).toContain('onSavedAs?.(result.asset.id)');
  });

  it('older Save As buttons use the shared label', () => {
    for (const rel of [
      'editor/animation/AnimationEditorPanel.jsx',
      'editor/animation/AnimationWorkspace.jsx',
      'editor/characters/CharactersInspectorPanel.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('SAVE_AS_LABEL');
      expect(src, rel).not.toMatch(/>\s*Save as…\s*</);
    }
  });
});

describe('Movie Works Save As', () => {
  beforeEach(() => {
    saveTimelineToProject.mockReset();
  });

  it('renames the sequence and saves it as a new timeline asset', async () => {
    const { saveSequenceAs } = await import('../editor/videoEditor/sequenceFiles.js');
    const { getVideoEditorState, setVideoEditorUi } = await import('../editor/videoEditor/videoEditorStore.js');
    setVideoEditorUi({ timelineAssetId: 'tl_original' });
    saveTimelineToProject.mockResolvedValue({ asset: { id: 'tl_copy', name: 'Trailer B' } });
    const refreshRegistry = vi.fn();

    const asset = await saveSequenceAs({ name: '  Trailer B ', refreshRegistry });

    expect(asset?.id).toBe('tl_copy');
    expect(saveTimelineToProject).toHaveBeenCalledTimes(1);
    const [{ assetId, sequence }] = saveTimelineToProject.mock.calls[0];
    expect(assetId).toBeNull();
    expect(sequence.name).toBe('Trailer B');
    const state = getVideoEditorState();
    expect(state.ui.timelineAssetId).toBe('tl_copy');
    expect(state.dirty).toBe(false);
    expect(refreshRegistry).toHaveBeenCalled();
  });

  it('does nothing without a name', async () => {
    const { saveSequenceAs } = await import('../editor/videoEditor/sequenceFiles.js');
    expect(await saveSequenceAs({ name: '  ' })).toBeNull();
    expect(saveTimelineToProject).not.toHaveBeenCalled();
  });
});
