/**
 * Turn the selected convex brush into the params of a Custom piece.
 * Actor scale is baked in so the piece has the size seen in the level; position and
 * rotation are placement, so they are left out.
 */

import { normalizeGeometry } from '../../geometry/convexBrush.js';
import { recenterGeometry } from '../../geometry/modularPiece/shapes.js';
import { validateGeometry } from '../../geometry/validate.js';

function scaled(geometry, scale) {
  const [sx, sy, sz] = [scale?.x ?? 1, scale?.y ?? 1, scale?.z ?? 1];
  const mirrored = sx * sy * sz < 0;
  return {
    ...geometry,
    vertices: geometry.vertices.map((v) => ({ id: v.id, p: [v.p[0] * sx, v.p[1] * sy, v.p[2] * sz] })),
    // A mirrored solid keeps outward normals only if every face loop is reversed.
    faces: mirrored
      ? geometry.faces.map((face) => ({ ...face, loop: [...face.loop].reverse() }))
      : geometry.faces,
  };
}

/**
 * @param {import('../../core/Actor.js').Actor[]} actors the current selection
 * @returns {{ ok: true, row: object } | { ok: false, message: string }}
 */
export function captureBrushPiece(actors) {
  if (actors.length !== 1) {
    return { ok: false, message: 'Select one Convex Brush in the level, then capture it.' };
  }
  const brush = actors[0].getComponent('ConvexBrush');
  if (!brush) {
    const convert = actors[0].getComponent('Brush') ? ' Use Convert to Convex Brush in Details first.' : '';
    return { ok: false, message: `"${actors[0].name}" is not a Convex Brush.${convert}` };
  }
  const source = normalizeGeometry(brush.geometry || brush.invalidGeometry);
  if (!source) {
    return { ok: false, message: brush.geometryError?.message || 'This brush has no geometry.' };
  }
  const checked = validateGeometry(scaled(source, actors[0].transform?.scale));
  if (!checked.ok) return { ok: false, message: checked.message };
  return {
    ok: true,
    row: {
      shape: 'custom',
      params: { geometry: recenterGeometry(checked.geometry) },
      color: brush.color,
    },
  };
}
