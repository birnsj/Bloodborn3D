/**
 * Spike content for the sky scene backdrop: a ring of distant boxes standing in for
 * distant buildings. Used only to prove the draw order (background, sky scene, level)
 * with post-processing on and off. Not wired to level data yet.
 */

import * as THREE from 'three';

const PALETTE = ['#2b3142', '#3a2f3f', '#24323a', '#4a3b2c', '#2f3b2a'];

export function buildSpikeSkyScene({ count = 24, radius = 220 } = {}) {
  const group = new THREE.Group();
  group.name = 'SkySceneSpike';
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const height = 18 + ((i * 37) % 6) * 9;
    const width = 10 + ((i * 13) % 4) * 4;
    const material = new THREE.MeshBasicMaterial({
      color: PALETTE[i % PALETTE.length],
      fog: false,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, width), material);
    box.position.set(
      Math.cos(angle) * radius,
      height / 2 - 2,
      Math.sin(angle) * radius,
    );
    group.add(box);
  }
  return group;
}
