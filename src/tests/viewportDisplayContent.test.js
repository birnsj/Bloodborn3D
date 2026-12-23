/**
 * Edit-only actor previews (NpcCharacter meshes) that still follow Lit / Unlit / Wireframe.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyDisplayMode,
  ensureEdgesOverlay,
  participatesInViewportDisplay,
  restoreDisplayMode,
  stampViewportDisplayContent,
} from '../runtime/viewport/viewportDisplay.js';

describe('viewport display content', () => {
  it('treats stamped editorOnly meshes as display content; plain helpers stay out', () => {
    const content = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
    content.userData.editorOnly = true;
    stampViewportDisplayContent(content);
    const helper = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    helper.userData.editorOnly = true;
    const brush = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());

    expect(participatesInViewportDisplay(content)).toBe(true);
    expect(participatesInViewportDisplay(helper)).toBe(false);
    expect(participatesInViewportDisplay(brush)).toBe(true);
  });

  it('applies unlit to stamped character meshes and leaves plain editor helpers alone', () => {
    const scene = new THREE.Scene();
    const content = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x224466, emissive: 0x000000 }),
    );
    content.userData.editorOnly = true;
    stampViewportDisplayContent(content);
    const helper = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x000000 }),
    );
    helper.userData.editorOnly = true;
    scene.add(content, helper);

    const state = applyDisplayMode(scene, [], 'unlit');
    expect(content.material.emissive.getHex()).toBe(0x224466);
    expect(helper.material.emissive.getHex()).toBe(0x000000);
    restoreDisplayMode(state);
    expect(content.material.emissive.getHex()).toBe(0x000000);
  });

  it('uses untextured material.wireframe for stamped content (no EdgesGeometry scribble)', () => {
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    const map = new THREE.Texture();
    const content = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x884422,
        map,
        emissive: 0x112233,
        emissiveMap: map,
        envMapIntensity: 1,
      }),
    );
    content.userData.editorOnly = true;
    stampViewportDisplayContent(content);
    group.add(content);
    scene.add(group);
    expect(ensureEdgesOverlay(content, group)).toBeNull();

    const state = applyDisplayMode(scene, [], 'wireframe');
    expect(content.visible).toBe(true);
    expect(content.material.wireframe).toBe(true);
    expect(content.material.map).toBeNull();
    expect(content.material.emissiveMap).toBeNull();
    expect(content.material.color.getHex()).toBe(0xc8d0d8);
    expect(content.material.envMapIntensity).toBe(0);
    restoreDisplayMode(state);
    expect(content.material.wireframe).toBe(false);
    expect(content.material.map).toBe(map);
    expect(content.material.color.getHex()).toBe(0x884422);
  });

  it('wireframe hides brush faces via material.visible so selection tint children still draw', () => {
    const scene = new THREE.Scene();
    const brush = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x336699 }),
    );
    // Level brushes keep a sibling EdgesGeometry overlay pointer.
    brush.userData.viewportEdgesOverlayChild = { userData: { viewportEdgesOverlay: true } };
    const tint = new THREE.Mesh(
      brush.geometry,
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.5 }),
    );
    tint.userData.editorOnly = true;
    tint.userData.bbSelectionChrome = true;
    brush.add(tint);
    scene.add(brush);

    const state = applyDisplayMode(scene, [], 'wireframe');
    expect(brush.visible).toBe(true);
    expect(brush.material.visible).toBe(false);
    expect(tint.visible).toBe(true);
    expect(tint.material.visible).toBe(true);
    restoreDisplayMode(state);
    expect(brush.material.visible).toBe(true);
  });

  it('wireframe uses material.wireframe for meshes without brush edge overlays', () => {
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xff0000, map: new THREE.Texture() }),
    );
    scene.add(mesh);
    const state = applyDisplayMode(scene, [], 'wireframe');
    expect(mesh.material.wireframe).toBe(true);
    expect(mesh.material.visible).toBe(true);
    expect(mesh.material.map).toBeNull();
    expect(mesh.material.color.getHex()).toBe(0xc8d0d8);
    restoreDisplayMode(state);
    expect(mesh.material.wireframe).toBe(false);
  });

  it('untextured hides surface maps and restores them', () => {
    const scene = new THREE.Scene();
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x884422,
        map,
        normalMap,
        emissive: 0x112233,
        emissiveMap: map,
      }),
    );
    scene.add(mesh);

    const state = applyDisplayMode(scene, [], 'untextured');
    expect(mesh.material.wireframe).toBe(false);
    expect(mesh.material.map).toBeNull();
    expect(mesh.material.normalMap).toBeNull();
    expect(mesh.material.emissiveMap).toBeNull();
    expect(mesh.material.color.getHex()).toBe(0x884422);
    expect(mesh.material.emissive.getHex()).toBe(0x112233);
    restoreDisplayMode(state);
    expect(mesh.material.map).toBe(map);
    expect(mesh.material.normalMap).toBe(normalMap);
    expect(mesh.material.emissiveMap).toBe(map);
  });

  it('treats the old textured display id as untextured', () => {
    const scene = new THREE.Scene();
    const map = new THREE.Texture();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map }),
    );
    scene.add(mesh);
    const state = applyDisplayMode(scene, [], 'textured');
    expect(mesh.material.map).toBeNull();
    restoreDisplayMode(state);
    expect(mesh.material.map).toBe(map);
  });

  it('wireframe leaves GridHelper LineSegments materials visible', () => {
    const scene = new THREE.Scene();
    const grid = new THREE.GridHelper(10, 10);
    scene.add(grid);
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];

    const state = applyDisplayMode(scene, [], 'wireframe');
    expect(grid.visible).toBe(true);
    for (const mat of mats) expect(mat.visible).toBe(true);
    restoreDisplayMode(state);
  });

  it('restores maps on a material that several meshes share', () => {
    const scene = new THREE.Scene();
    const map = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ color: 0x884422, map });
    // Stair steps share one material.
    scene.add(
      new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material),
      new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material),
    );
    for (const mode of ['untextured', 'wireframe']) {
      const state = applyDisplayMode(scene, [], mode);
      restoreDisplayMode(state);
      expect(material.map, mode).toBe(map);
      expect(material.color.getHex(), mode).toBe(0x884422);
    }
  });
});
