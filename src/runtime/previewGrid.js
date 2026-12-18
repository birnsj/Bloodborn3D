import * as THREE from 'three';
import { toMeters } from '../core/units.js';
import { DEFAULT_VIEWPORT_COLORS } from './sceneView/shared.js';

/**
 * Orient a GridHelper to the construction plane for a camera mode.
 * Same rotations as Level SceneView (`_applyGridPlane`).
 * @param {THREE.Object3D|null|undefined} helper
 * @param {'xz'|'xy'|'zy'} plane
 */
export function applyGridPlane(helper, plane) {
  if (!helper) return;
  helper.rotation.set(0, 0, 0);
  // GridHelper lies on XZ by default.
  if (plane === 'xy') {
    helper.rotation.x = Math.PI / 2;
  } else if (plane === 'zy') {
    helper.rotation.z = Math.PI / 2;
  }
  helper.updateMatrixWorld(true);
}

/**
 * Floor / construction grid whose cell size matches the Level editor grid
 * (editor units → meters). Colors match Level viewport defaults.
 * @param {number} gridSizeEu
 * @param {{ extentMeters?: number, colorCenter?: number, colorGrid?: number }} [opts]
 */
export function createPreviewGridHelper(gridSizeEu, {
  extentMeters = 6,
  colorCenter = DEFAULT_VIEWPORT_COLORS.gridMajor,
  colorGrid = DEFAULT_VIEWPORT_COLORS.gridMinor,
} = {}) {
  const cell = Math.max(toMeters(Number(gridSizeEu) || 25), 0.01);
  const divisions = Math.max(2, Math.round(extentMeters / cell) * 2);
  const size = divisions * cell;
  const grid = new THREE.GridHelper(size, divisions, colorCenter, colorGrid);
  grid.name = 'PreviewGrid';
  grid.userData.bbPreviewGrid = true;
  // Skip Lit / Unlit / Wireframe material passes (same as Level construction grid).
  grid.userData.editorOnly = true;
  return grid;
}
