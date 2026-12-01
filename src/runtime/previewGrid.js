import * as THREE from 'three';
import { toMeters } from '../core/units.js';

/**
 * Floor grid whose cell size matches the Level editor grid (editor units → meters).
 * @param {number} gridSizeEu
 * @param {{ extentMeters?: number, colorCenter?: number, colorGrid?: number }} [opts]
 */
export function createPreviewGridHelper(gridSizeEu, {
  extentMeters = 6,
  colorCenter = 0x3a4555,
  colorGrid = 0x2a3340,
} = {}) {
  const cell = Math.max(toMeters(Number(gridSizeEu) || 25), 0.01);
  const divisions = Math.max(2, Math.round(extentMeters / cell) * 2);
  const size = divisions * cell;
  const grid = new THREE.GridHelper(size, divisions, colorCenter, colorGrid);
  grid.name = 'PreviewGrid';
  grid.userData.bbPreviewGrid = true;
  return grid;
}
