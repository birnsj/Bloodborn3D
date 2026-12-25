/**
 * Three.js adapter for the engine-neutral modular piece mesh.
 */

import * as THREE from 'three';
import { toMeters } from '../core/units.js';
import { buildModularPiece } from '../geometry/modularPiece/meshBuilder.js';

/** @returns {THREE.BufferGeometry|null} null when the parameters cannot make a solid. */
export function createModularPieceGeometry(source) {
  const piece = buildModularPiece(source?.shape, source?.params);
  if (!piece.ok) return null;

  const positions = [];
  const normals = [];
  const uvs = [];
  for (const surface of piece.surfaces) {
    for (const value of surface.positions) positions.push(toMeters(value));
    for (const value of surface.normals) normals.push(value);
    for (const value of surface.uvs) uvs.push(value);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
