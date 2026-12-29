// @vitest-environment jsdom
/**
 * Startup loading bar: progress follows assets, the restored level, the first world
 * build, and the open level's meshes. A stuck mesh cannot hold the editor closed forever.
 */
import { describe, expect, it } from 'vitest';
import {
  countPendingLevelMeshes,
  editorBootProgress,
  levelMeshesReady,
} from '../editor/boot/editorBootProgress.js';

describe('editor boot progress', () => {
  it('advances through assets, level, world, then meshes', () => {
    expect(editorBootProgress({}).label).toBe('Loading assets…');
    expect(editorBootProgress({ assetsReady: true }).label).toBe('Loading level…');
    expect(editorBootProgress({ assetsReady: true, levelReady: true }).label).toBe('Building the level…');
    expect(editorBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
    }).label).toBe('Loading level meshes…');
    const done = editorBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
      meshesReady: true,
    });
    expect(done.ready).toBe(true);
    expect(done.fraction).toBe(1);
  });

  it('counts static-mesh placeholders and pending character meshes', () => {
    const scene = {
      traverse(visit) {
        visit({ userData: { placeholder: true } });
        visit({ userData: { characterPending: true } });
        visit({ userData: {} });
      },
    };
    expect(countPendingLevelMeshes(scene)).toBe(2);
    expect(countPendingLevelMeshes(null)).toBe(0);
  });

  it('releases the mesh step when nothing is pending, or when the wait times out', () => {
    expect(levelMeshesReady({ worldReady: false, pendingMeshes: 0 })).toBe(false);
    expect(levelMeshesReady({ worldReady: true, pendingMeshes: 0 })).toBe(true);
    expect(levelMeshesReady({ worldReady: true, pendingMeshes: 2, waitedMs: 100, timeoutMs: 200 })).toBe(false);
    expect(levelMeshesReady({ worldReady: true, pendingMeshes: 2, waitedMs: 200, timeoutMs: 200 })).toBe(true);
  });
});
