import * as THREE from 'three';

/**
 * Editor-only facing arrow for the PlayerSpawn actor.
 *
 * Lies on the floor and points down local -Z. Play forward is
 * (-sin yaw, 0, -cos yaw) (playInput.js). The spawn group is drawn with the
 * yaw of that local -Z, so the arrow aims where the player starts looking
 * even when the saved Euler is a flipped equivalent of that yaw.
 */
const SHAFT_LENGTH = 0.55; // meters
const SHAFT_RADIUS = 0.035;
const TIP_LENGTH = 0.28;
const TIP_RADIUS = 0.12;
// The meshes lie on their side, so their centre must sit one radius above the floor
// or half the arrow sinks into it.
const FLOOR_LIFT = TIP_RADIUS;
const ARROW_COLOR = 0x44cc66;

/**
 * Builds the arrow as a child group. Geometry is authored along +Y, then
 * tipped onto the floor with rotation.x = -PI/2, which maps +Y to -Z.
 */
export function createPlayerSpawnArrow() {
  const material = new THREE.MeshBasicMaterial({ color: ARROW_COLOR });
  const arrow = new THREE.Group();
  arrow.name = 'PlayerSpawnArrow';

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(SHAFT_RADIUS, SHAFT_RADIUS, SHAFT_LENGTH, 8),
    material,
  );
  shaft.rotation.x = -Math.PI / 2;
  shaft.position.set(0, FLOOR_LIFT, -SHAFT_LENGTH / 2);

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(TIP_RADIUS, TIP_LENGTH, 12),
    material,
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0, FLOOR_LIFT, -(SHAFT_LENGTH + TIP_LENGTH / 2));

  arrow.add(shaft, tip);
  return arrow;
}
