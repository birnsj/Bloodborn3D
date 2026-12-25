/**
 * Automatic piece names derived from shape and dimensions.
 */

import { SHAPE_LABELS, shapeDimensionsEu } from './shapes.js';

function num(value) {
  return String(Math.round(Number(value) * 100) / 100);
}

export function autoPieceName(shape, params) {
  const label = SHAPE_LABELS[shape] || SHAPE_LABELS.box;
  switch (shape) {
    case 'cylinder':
    case 'cone':
      return `${label}_R${num(params.radius)}_H${num(params.height)}`;
    case 'sphere':
      return `${label}_R${num(params.radius)}`;
    default: {
      const d = shapeDimensionsEu(shape, params);
      const size = `${label}_${num(d.x)}x${num(d.y)}x${num(d.z)}`;
      // Two corners with the same footprint differ only by wall thickness.
      return shape === 'corner' ? `${size}_T${num(params.thickness)}` : size;
    }
  }
}
