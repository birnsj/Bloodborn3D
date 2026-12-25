/**
 * Project Art floating preview branch-out actions.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { __testResetAiAssetsUi, getAiAssetsUiState } from '../editor/aiAssets/aiAssetsUiStore.js';
import {
  canHandoffProjectArtFloatItem,
  resolveProjectArtFloatHandoffItem,
  runProjectArtFloatHandoff,
} from '../editor/projectArt/projectArtFloatHandoff.js';
import { __testResetProjectArt } from '../editor/projectArt/projectArtStore.js';

describe('projectArtFloatHandoff', () => {
  beforeEach(() => {
    __testResetProjectArt();
    __testResetAiAssetsUi();
  });

  it('accepts library and Drive items, and rejects staged URL-only previews', () => {
    expect(canHandoffProjectArtFloatItem({
      id: 'art_1',
      relativePath: 'Environments/wall.png',
    })).toBe(true);
    expect(canHandoffProjectArtFloatItem({
      id: 'drv_1',
      source: 'gdrive',
      driveFileId: 'file_abc',
    })).toBe(true);
    expect(canHandoffProjectArtFloatItem({
      id: 'openart-ref:a.png',
      imageUrl: '/api/openart?action=staging-file&stagingId=ref_a',
    })).toBe(false);
  });

  it('falls back to the float snapshot when the library has no live record', () => {
    const snap = {
      id: 'art_1',
      title: 'Wall',
      relativePath: 'Environments/wall.png',
      source: 'local',
    };
    expect(resolveProjectArtFloatHandoffItem(snap)).toEqual(snap);
  });

  it('Use as Reference pins the preview image without spending', async () => {
    const res = await runProjectArtFloatHandoff('use-as-reference', {
      item: {
        id: 'art_1',
        title: 'Wall',
        relativePath: 'Environments/wall.png',
        source: 'local',
      },
    });
    expect(res.ok).toBe(true);
    expect(getAiAssetsUiState().generationReferences.map((ref) => ref.id)).toEqual(['art_1']);
  });

  it('refuses a staged URL-only preview', async () => {
    const res = await runProjectArtFloatHandoff('send-generation', {
      item: {
        id: 'meshy-reference',
        imageUrl: '/api/meshy/ref.png',
      },
    });
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/cannot be sent/i);
  });
});
