import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPlayerSpawnArrow } from '../runtime/sceneView/playerSpawnArrow.js';

/**
 * The arrow must point where Play starts the player looking.
 * playInput.js: forward = (-sin yaw, 0, -cos yaw) on XZ.
 */
function arrowTipDirection(yawDegrees) {
  const parent = new THREE.Group();
  parent.rotation.y = THREE.MathUtils.degToRad(yawDegrees);
  const arrow = createPlayerSpawnArrow();
  parent.add(arrow);
  parent.updateMatrixWorld(true);

  const tipMesh = arrow.children[1];
  const tipWorld = new THREE.Vector3();
  tipMesh.getWorldPosition(tipWorld);
  const originWorld = new THREE.Vector3();
  parent.getWorldPosition(originWorld);
  const dir = tipWorld.sub(originWorld);
  dir.y = 0;
  return dir.normalize();
}

describe('createPlayerSpawnArrow', () => {
  it('lies flat with a shaft and a tip', () => {
    const arrow = createPlayerSpawnArrow();
    expect(arrow.children).toHaveLength(2);
    const bounds = new THREE.Box3().setFromObject(arrow);
    expect(bounds.min.y).toBeGreaterThan(-0.005);
    expect(bounds.max.y).toBeLessThan(0.3);
  });

  it.each([0, 45, 90, 180, -135, 270])('points along Play forward at yaw %s°', (yaw) => {
    const rad = THREE.MathUtils.degToRad(yaw);
    const expected = new THREE.Vector3(-Math.sin(rad), 0, -Math.cos(rad));
    const dir = arrowTipDirection(yaw);
    expect(dir.x).toBeCloseTo(expected.x, 6);
    expect(dir.z).toBeCloseTo(expected.z, 6);
  });

  it('points along Play forward when the group uses the spawn facing yaw', () => {
    const dir = arrowTipDirection(180);
    expect(dir.x).toBeCloseTo(0, 6);
    expect(dir.z).toBeCloseTo(1, 6);
  });
});
