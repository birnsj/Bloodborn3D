import { describe, expect, it } from 'vitest';
import {
  addCollisionShape,
  addPawnSocket,
  createDefaultPlayerPawnHierarchy,
} from '../characters/playerPawnHierarchy.js';
import { DEFAULT_WORLD_PLAY } from '../core/worldPlay.js';
import { toMeters } from '../core/units.js';
import {
  authoredPositionFromPreviewLocal,
  createPawnHierarchyPreview,
  disposePawnHierarchyPreview,
  isPawnPreviewMovable,
  resolvePawnPreviewCameraPose,
} from '../runtime/play/pawnHierarchyPreview.js';

function nodeWorld(group, id) {
  let found = null;
  group.traverse((obj) => {
    if (obj.userData?.bbPawnNodeId === id) found = obj;
  });
  const p = found.position.clone();
  found.parent.localToWorld(p);
  group.worldToLocal(p);
  return p;
}

describe('pawnHierarchyPreview', () => {
  it('does not dispose a parented character mesh when tearing down the preview', async () => {
    const THREE = await import('three');
    const h = createDefaultPlayerPawnHierarchy();
    const { group } = createPawnHierarchyPreview(h);
    const meshNode = (() => {
      let found = null;
      group.traverse((obj) => {
        if (obj.userData?.bbPawnNodeId === 'mesh') found = obj;
      });
      return found;
    })();
    const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    geo.userData = { bbShared: true };
    const mat = new THREE.MeshBasicMaterial({ color: 0xff00ff });
    mat.userData = { bbShared: true };
    const character = new THREE.Mesh(geo, mat);
    character.userData.bbPawnCharacterMesh = true;
    meshNode.add(character);

    disposePawnHierarchyPreview(group);
    expect(geo.uuid).toBeTruthy();
    expect(() => geo.computeBoundingSphere()).not.toThrow();
    expect(mat.uuid).toBeTruthy();
    group.remove(character);
    geo.dispose();
    mat.dispose();
  });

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

  it('resolves resting Play poses per controller mode', () => {
    const h = createDefaultPlayerPawnHierarchy();
    const fp = resolvePawnPreviewCameraPose(h, { ...DEFAULT_WORLD_PLAY, controller: 'firstPerson' });
    expect(fp.mode).toBe('firstPerson');
    expect(fp.camera.y).toBeCloseTo(toMeters(160 - 80), 5);
    expect(fp.boom.x).toBe(0);

    const tp = resolvePawnPreviewCameraPose(h, { ...DEFAULT_WORLD_PLAY, controller: 'thirdPerson' });
    expect(tp.mode).toBe('thirdPerson');
    expect(tp.boom.z).toBeCloseTo(toMeters(350), 5);
    expect(tp.boom.y).toBeCloseTo(toMeters(120), 5);
    expect(tp.boom.x).toBeCloseTo(toMeters(40), 5);

    const iso = resolvePawnPreviewCameraPose(h, { ...DEFAULT_WORLD_PLAY, controller: 'isometric' });
    expect(iso.mode).toBe('isometric');
    expect(Math.hypot(iso.boom.x, iso.boom.y, iso.boom.z)).toBeCloseTo(toMeters(1200), 3);
  });

  it('places third-person boom behind the capsule when play is supplied', () => {
    const h = createDefaultPlayerPawnHierarchy();
    const { group, viewDistance } = createPawnHierarchyPreview(h, {
      play: { ...DEFAULT_WORLD_PLAY, controller: 'thirdPerson' },
    });
    const boom = nodeWorld(group, 'boom');
    expect(boom.z).toBeCloseTo(toMeters(350), 4);
    expect(viewDistance).toBeGreaterThan(4);
    disposePawnHierarchyPreview(group);
  });

  it('keeps authored node positions when play is omitted', () => {
    const h = createDefaultPlayerPawnHierarchy();
    const { group } = createPawnHierarchyPreview(h);
    const boom = nodeWorld(group, 'boom');
    expect(boom.x).toBeCloseTo(0, 5);
    expect(boom.y).toBeCloseTo(0, 5);
    expect(boom.z).toBeCloseTo(0, 5);
    disposePawnHierarchyPreview(group);
  });

  it('converts preview local meters back to authored editor-unit offsets', () => {
    const h = createDefaultPlayerPawnHierarchy();
    const { group } = createPawnHierarchyPreview(h, {
      play: { ...DEFAULT_WORLD_PLAY, controller: 'thirdPerson' },
    });
    let boom = null;
    group.traverse((obj) => {
      if (obj.userData?.bbPawnNodeId === 'boom') boom = obj;
    });
    expect(authoredPositionFromPreviewLocal(boom)).toEqual({ x: 0, y: 0, z: 0 });
    boom.position.z += toMeters(50);
    expect(authoredPositionFromPreviewLocal(boom)).toEqual({ x: 0, y: 0, z: 50 });
    expect(isPawnPreviewMovable('boom', 'boom')).toBe(true);
    expect(isPawnPreviewMovable('root', 'root')).toBe(false);
    disposePawnHierarchyPreview(group);
  });
});
