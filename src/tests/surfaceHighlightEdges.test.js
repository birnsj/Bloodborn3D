import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';
import {
  buildSurfaceFaceEdgeGeometry,
  buildSurfaceFaceEdgeGeometryFromRanges,
} from '../runtime/surfaceHighlightEdges.js';

describe('surfaceHighlightEdges', () => {
  it('builds boundary edges for one box face from triangle ranges', () => {
    const geo = new THREE.BoxGeometry(2, 2, 2);
    // First face = tris 0..2 → 4 boundary edges → 8 verts.
    const edges = buildSurfaceFaceEdgeGeometryFromRanges(geo, [[0, 2]]);
    expect(edges).toBeTruthy();
    expect(edges.attributes.position.count).toBe(8);
    edges.dispose();
  });

  it('outlines only the selected surfaceId on a box mesh (not other faces)', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mats = BOX_SURFACE_IDS.map(() => new THREE.MeshStandardMaterial());
    const mesh = new THREE.Mesh(geo, mats);
    mesh.userData.surfaceScheme = 'box';
    mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
    mesh.userData.pickable = true;

    const px = buildSurfaceFaceEdgeGeometry(mesh, 'px');
    const nx = buildSurfaceFaceEdgeGeometry(mesh, 'nx');
    expect(px).toBeTruthy();
    expect(nx).toBeTruthy();
    // Different faces → different edge positions (not the same buffer).
    expect(Array.from(px.attributes.position.array)).not.toEqual(
      Array.from(nx.attributes.position.array),
    );
    px.dispose();
    nx.dispose();
  });

  it('returns null when the surfaceId is missing', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    mesh.userData.surfaceScheme = 'box';
    expect(buildSurfaceFaceEdgeGeometry(mesh, 'nope')).toBeNull();
  });

  it('grouped scheme outlines only groups whose surfaceIds entry matches', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    // Two tris per face → six groups already present on BoxGeometry.
    const surfaceIds = ['a', 'a', 'b', 'b', 'c', 'c'];
    const mats = surfaceIds.map(() => new THREE.MeshStandardMaterial());
    const mesh = new THREE.Mesh(geo, mats);
    mesh.userData.surfaceScheme = 'grouped';
    mesh.userData.surfaceIds = surfaceIds;

    const a = buildSurfaceFaceEdgeGeometry(mesh, 'a');
    const b = buildSurfaceFaceEdgeGeometry(mesh, 'b');
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    // 'a' covers two faces (8 boundary edges each before merge across faces —
    // shared edges between the two 'a' faces drop out, so fewer than 16 verts).
    expect(a.attributes.position.count).toBeGreaterThan(0);
    expect(Array.from(a.attributes.position.array)).not.toEqual(
      Array.from(b.attributes.position.array),
    );
    a.dispose();
    b.dispose();
  });
});
