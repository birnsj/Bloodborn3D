/**
 * Project Art floating image preview (Asset Viewer–style, fitted to the image).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  __testResetProjectArtFloat,
  closeProjectArtFloat,
  getProjectArtFloatState,
  openProjectArtFloat,
  snapshotFloatItem,
} from '../editor/projectArt/projectArtFloatStore.js';
import { projectArtPanelFiles } from './helpers/projectArtPanelSource.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('Project Art float store', () => {
  beforeEach(() => {
    __testResetProjectArtFloat();
  });

  it('snapshots local and Drive items for URL resolution', () => {
    expect(snapshotFloatItem({
      id: 'art_1',
      title: 'Wall',
      relativePath: 'Environments/wall.png',
    })).toEqual({
      id: 'art_1',
      title: 'Wall',
      relativePath: 'Environments/wall.png',
      source: 'local',
      driveFileId: null,
      driveLibraryId: null,
      imageUrl: null,
    });
    expect(snapshotFloatItem({
      id: 'drv_1',
      title: 'Drive shot',
      source: 'gdrive',
      driveFileId: 'file_abc',
      driveLibraryId: 'lib_1',
    })?.driveFileId).toBe('file_abc');
    expect(snapshotFloatItem({
      id: 'openart-ref:a.png',
      title: 'a.png',
      imageUrl: '/api/openart?action=staging-file&stagingId=ref_a',
    })).toMatchObject({
      id: 'openart-ref:a.png',
      imageUrl: '/api/openart?action=staging-file&stagingId=ref_a',
    });
    expect(snapshotFloatItem({ id: 'empty' })).toBeNull();
    expect(snapshotFloatItem(null)).toBeNull();
  });

  it('opens a second image beside the first and closes the focused window last', () => {
    openProjectArtFloat({
      id: 'a',
      title: 'A',
      relativePath: 'a.png',
    });
    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().item?.id).toBe('a');

    openProjectArtFloat({
      id: 'b',
      title: 'B',
      relativePath: 'b.png',
    });
    expect(getProjectArtFloatState().windows).toHaveLength(2);
    expect(getProjectArtFloatState().item?.id).toBe('b');

    closeProjectArtFloat();
    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().item?.id).toBe('a');

    closeProjectArtFloat();
    expect(getProjectArtFloatState().visible).toBe(false);
    expect(getProjectArtFloatState().item?.id).toBe('a');
  });
});

describe('Project Art float wiring (source)', () => {
  it('the float opens from the right-click menu (the gallery double-click opens the Image Editor); shell mounts the viewer', () => {
    // The panel is split across a few files; the gallery tile double-click lives in ProjectArtGallery.jsx.
    const panel = [
      ...projectArtPanelFiles(),
      'ProjectArtGallery.jsx',
      'GenerationReferencesTray.jsx',
      'ArtPreviewDetail.jsx',
    ].map((name) => readSrc(`editor/projectArt/${name}`)).join('\n');
    const shell = readSrc('editor/layout/EditorShell.jsx');
    const viewer = readSrc('editor/projectArt/ProjectArtFloatViewer.jsx');
    const windowSrc = readSrc('editor/projectArt/ProjectArtFloatWindow.jsx');
    expect(panel).toContain('openProjectArtFloat');
    expect(panel).toContain('onDoubleClick');
    expect(shell).toContain('ProjectArtFloatViewer');
    expect(viewer).toContain('ProjectArtFloatWindow');
    expect(viewer).toContain('state.windows');
    expect(windowSrc).toContain('bb-dialog--asset-preview');
    expect(windowSrc).toContain('fitProjectArtFloatSize');
    expect(windowSrc).not.toContain('Preview zoom');
    expect(windowSrc).toContain('Select Region');
    expect(windowSrc).toContain('Send Region to Generation');
    expect(windowSrc).toContain('sendRegionToGeneration');
    expect(windowSrc).toContain('generateFaceTextureFromRegion');
    expect(windowSrc).toContain('Generate Texture');
    expect(windowSrc).not.toContain('bb-dialog-backdrop');
  });
});
