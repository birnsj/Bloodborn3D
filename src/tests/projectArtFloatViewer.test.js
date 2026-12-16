/**
 * Project Art floating image preview (Asset Viewer–style, with zoom).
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

  it('opens, replaces, and closes without dropping the last item snapshot', () => {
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
    expect(getProjectArtFloatState().item?.id).toBe('b');

    closeProjectArtFloat();
    expect(getProjectArtFloatState().visible).toBe(false);
    expect(getProjectArtFloatState().item?.id).toBe('b');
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
    expect(panel).toContain('openProjectArtFloat');
    expect(panel).toContain('onDoubleClick');
    expect(shell).toContain('ProjectArtFloatViewer');
    expect(viewer).toContain('bb-dialog--asset-preview');
    expect(viewer).toContain('Zoom');
    expect(viewer).toContain('onWheel');
    expect(viewer).toContain('Select Region');
    expect(viewer).toContain('Send Region to Generation');
    expect(viewer).toContain('sendRegionToGeneration');
    expect(viewer).toContain('generateFaceTextureFromRegion');
    expect(viewer).toContain('Generate Texture');
    expect(viewer).not.toContain('bb-dialog-backdrop');
  });
});
