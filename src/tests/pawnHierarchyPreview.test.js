import { describe, expect, it } from 'vitest';
import {
  addCollisionShape,
  addPawnSocket,
  createDefaultPlayerPawnHierarchy,
} from '../characters/playerPawnHierarchy.js';
import {
  createPawnHierarchyPreview,
  disposePawnHierarchyPreview,
} from '../runtime/play/pawnHierarchyPreview.js';

describe('pawnHierarchyPreview', () => {
  it('builds a marker for every hierarchy node', () => {
    let h = createDefaultPlayerPawnHierarchy();
    h = addPawnSocket(h, { name: 'Weapon', parentId: 'attachments' });
    h = addCollisionShape(h, { shape: 'sphere', radius: 25 });
    const { group, focusY } = createPawnHierarchyPreview(h);
    expect(focusY).toBeGreaterThan(0);

    const ids = new Set();
    group.traverse((obj) => {
      if (obj.userData?.bbPawnNodeId) ids.add(obj.userData.bbPawnNodeId);
    });
    for (const node of h.nodes) {
      expect(ids.has(node.id)).toBe(true);
    }
    disposePawnHierarchyPreview(group);
  });
});
