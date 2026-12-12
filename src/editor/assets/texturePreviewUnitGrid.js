import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { TEXTURE_TILE_EDITOR_UNITS } from '../../geometry/uvMapping.js';

/**
 * Ortho frustum half-extents that keep world units square on a non-square canvas.
 * Never stretch the display when a docked panel is resized — only letterbox via FOV.
 */
export function orthoHalfExtents(baseHalf, aspect) {
  const a = Number(aspect);
  const safe = Number.isFinite(a) && a > 0 ? a : 1;
  if (safe >= 1) return { halfX: baseHalf * safe, halfY: baseHalf };
  return { halfX: baseHalf, halfY: baseHalf / safe };
}

/**
 * XY line grid for the Texture Editor preview.
 * Preview space is meters: one UV tile = TEXTURE_TILE_EDITOR_UNITS (100 eu = 1 m).
 * Minor lines follow the editor construction grid; brighter lines every 1 m (tile).
 */
export function createTextureUnitGrid(gridSizeEditorUnits = 25, {
  extentTiles = 4,
  minorColor = 0x2e3848,
  tileColor = 0x6a86a8,
  axisColor = 0x8ab4d8,
} = {}) {
  const stepEu = Math.max(1, Number(gridSizeEditorUnits) || 25);
  const tileM = toMeters(TEXTURE_TILE_EDITOR_UNITS);
  const half = (extentTiles * tileM) / 2;

  const positions = [];
  const colors = [];
  const minor = new THREE.Color(minorColor);
  const tile = new THREE.Color(tileColor);
  const axis = new THREE.Color(axisColor);

  const pushLine = (x0, y0, x1, y1, color) => {
    positions.push(x0, y0, 0.01, x1, y1, 0.01);
    colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
  };

  const colorFor = (coordM) => {
    if (Math.abs(coordM) < 1e-9) return axis;
    const tiles = coordM / tileM;
    if (Math.abs(tiles - Math.round(tiles)) < 1e-6) return tile;
    return minor;
  };

  // Iterate in editor units to avoid float drift, then convert to meters.
  const halfEu = (extentTiles * TEXTURE_TILE_EDITOR_UNITS) / 2;
  for (let eu = -halfEu; eu <= halfEu + 1e-6; eu += stepEu) {
    const m = toMeters(eu);
    const c = colorFor(m);
    pushLine(m, -half, m, half, c);
    pushLine(-half, m, half, m, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    toneMapped: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.renderOrder = 2;
  lines.frustumCulled = false;
  return lines;
}

export function textureTileMeters() {
  return toMeters(TEXTURE_TILE_EDITOR_UNITS);
}
