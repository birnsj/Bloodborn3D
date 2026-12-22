import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { UvFaceWidget } from '../runtime/uvFaceWidget.js';

const FRAME = {
  center: [0, 0, 0],
  e1: [1, 0, 0],
  e2: [0, 1, 0],
  normal: [0, 0, 1],
};

function cameraLookingAtOrigin() {
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return cam;
}

function pickAt(widget, camera, world) {
  const ndc = world.clone().project(camera);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
  return widget.pick(raycaster);
}

describe('UvFaceWidget', () => {
  it('sits on the face centre aligned to the face plane', () => {
    const scene = new THREE.Scene();
    const widget = new UvFaceWidget(scene);
    widget.update({
      center: [1, 2, 3],
      e1: [0, 1, 0],
      e2: [0, 0, 1],
      normal: [1, 0, 0],
    }, 'move');
    widget.setVisible(true);
    expect(widget.root.position.x).toBeCloseTo(1, 5);
    expect(widget.root.position.y).toBeCloseTo(2, 5);
    expect(widget.root.position.z).toBeCloseTo(3, 5);
    const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(widget.root.quaternion);
    expect(xAxis.y).toBeCloseTo(1, 5);
    widget.dispose();
  });

  it('shows only the handles for the current UV operation', () => {
    const scene = new THREE.Scene();
    const widget = new UvFaceWidget(scene);
    widget.update(FRAME, 'move');
    widget.setVisible(true);
    expect(widget.scrollGroup.visible).toBe(true);
    expect(widget.rotateGroup.visible).toBe(false);
    expect(widget.scaleGroup.visible).toBe(false);
    widget.setMode('rotate');
    expect(widget.scrollGroup.visible).toBe(false);
    expect(widget.rotateGroup.visible).toBe(true);
    widget.setMode('scale');
    expect(widget.scaleGroup.visible).toBe(true);
    expect(widget.rotateGroup.visible).toBe(false);
    widget.dispose();
  });

  it('picks scroll, rotate and scale handles, and ignores a hidden widget', () => {
    const scene = new THREE.Scene();
    const widget = new UvFaceWidget(scene);
    const cam = cameraLookingAtOrigin();
    widget.update(FRAME, 'move');
    widget.setVisible(true);
    widget.updateScreenScale(cam);
    const scale = widget.root.scale.x;
    expect(pickAt(widget, cam, new THREE.Vector3(0.5 * scale, 0, 0))?.handle).toBe('e1');
    expect(pickAt(widget, cam, new THREE.Vector3(0, 0.5 * scale, 0))?.handle).toBe('e2');

    widget.setMode('rotate');
    expect(pickAt(widget, cam, new THREE.Vector3(0.58 * scale, 0, 0))?.handle).toBe('rotate');

    widget.setMode('scale');
    expect(pickAt(widget, cam, new THREE.Vector3(0, 0, 0))?.handle).toBe('scale');

    widget.setVisible(false);
    expect(pickAt(widget, cam, new THREE.Vector3(0, 0, 0))).toBeNull();
    widget.dispose();
  });
});
