import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applySkinWeightVisualization,
  boneIndexToColor,
  clearSkinWeightVisualization,
  fillSkinWeightVertexColors,
  setSkinWeightWireframe,
} from '../editor/meshy/skinWeightOverlay.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

function makeSkinnedGeo(vertexCount = 2) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(vertexCount * 3);
  const skinIndex = new Float32Array(vertexCount * 4);
  const skinWeight = new Float32Array(vertexCount * 4);
  for (let i = 0; i < vertexCount; i += 1) {
    pos[i * 3] = i;
    skinIndex[i * 4] = i % 3;
    skinWeight[i * 4] = 1;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  return geo;
}

describe('skinWeightOverlay', () => {
  it('maps bone indices to distinct hues', () => {
    const a = boneIndexToColor(0, new THREE.Color());
    const b = boneIndexToColor(1, new THREE.Color());
    expect(a.getHex()).not.toBe(b.getHex());
  });

  it('writes blended vertex colors from skin weights', () => {
    const geo = makeSkinnedGeo(1);
    expect(fillSkinWeightVertexColors(geo)).toBe(true);
    const color = geo.getAttribute('color');
    expect(color).toBeTruthy();
    expect(color.count).toBe(1);
    const expected = boneIndexToColor(0, new THREE.Color());
    expect(color.getX(0)).toBeCloseTo(expected.r, 5);
    expect(color.getY(0)).toBeCloseTo(expected.g, 5);
    expect(color.getZ(0)).toBeCloseTo(expected.b, 5);
  });

  it('returns false without skin attributes', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    expect(fillSkinWeightVertexColors(geo)).toBe(false);
  });

  it('swaps skinned materials and restores them', () => {
    const bone = new THREE.Bone();
    const skeleton = new THREE.Skeleton([bone]);
    const geo = makeSkinnedGeo(1);
    const original = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const mesh = new THREE.SkinnedMesh(geo, original);
    mesh.bind(skeleton);
    const root = new THREE.Group();
    root.add(mesh);

    const handle = applySkinWeightVisualization(root);
    expect(handle.meshes).toHaveLength(1);
    expect(mesh.material).not.toBe(original);
    expect(mesh.material.userData.bbSkinWeightViz).toBe(true);
    expect(mesh.material.vertexColors).toBe(true);
    expect(mesh.material.wireframe).toBe(false);

    clearSkinWeightVisualization(handle);
    expect(mesh.material).toBe(original);
    expect(handle.meshes).toHaveLength(0);
  });

  it('supports wireframe together with weight colors', () => {
    const bone = new THREE.Bone();
    const skeleton = new THREE.Skeleton([bone]);
    const geo = makeSkinnedGeo(1);
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    mesh.bind(skeleton);
    const root = new THREE.Group();
    root.add(mesh);

    const handle = applySkinWeightVisualization(root, { wireframe: true });
    expect(mesh.material.wireframe).toBe(true);
    expect(mesh.material.vertexColors).toBe(true);

    setSkinWeightWireframe(handle, false);
    expect(mesh.material.wireframe).toBe(false);
    setSkinWeightWireframe(handle, true);
    expect(mesh.material.wireframe).toBe(true);

    clearSkinWeightVisualization(handle);
  });

  it('documents Show Weights help', () => {
    const entry = getHelpEntry('characters.showWeights');
    expect(entry?.title).toBe('Show Weights');
    expect(entry?.body).toMatch(/skin weights/i);
    expect(entry?.body).toMatch(/Wireframe/);
    expect(entry?.body).toMatch(/Avatars/);
    expect(entry?.body).toMatch(/Motion Shop/);
    const wire = getHelpEntry('characters.showWireframe');
    expect(wire?.body).toMatch(/Show Weights|Weights/);
  });
});
