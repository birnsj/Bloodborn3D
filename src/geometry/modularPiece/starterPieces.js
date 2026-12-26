/**
 * Engine Content modular-piece starters, sized from the building-set metrics.
 * 100 eu = 1 m. Wall / story 300 eu, thickness 20 eu, door 100×220 eu,
 * window 100×120 eu with the sill at 100 eu. Texture density is 2048 px/m:
 * one tile covers 1 m, and larger faces repeat that tile.
 */

import { validateShapeParams, normalizeShapeParams } from './shapes.js';

export const STARTER_GRID = Object.freeze({
  style: 'measure',
  measure: '2048',
  spacingEu: 25,
  texelsPerMeter: 2048,
});

export const STARTER_PIECE_FOLDER = 'Engine Content/Modular Pieces';

const STORY = 300;
const THICK = 20;
const DOOR_W = 100;
const DOOR_H = 220;
const WINDOW_W = 100;
const WINDOW_H = 120;

const piece = (id, name, shape, params) => ({
  id: `prefab_starter_${id}`,
  name,
  shape,
  params,
});

/** Doorway outer size: opening plus a wall-thickness jamb on each side. */
const DOOR_OUTER_W = DOOR_W + THICK * 2;
const DOOR_RISE_ROMAN = DOOR_W / 2;
const DOOR_RISE_GOTHIC = 80;

export const STARTER_PIECES = Object.freeze([
  piece('wall_1m', 'Wall 1 m', 'box', { width: 100, height: STORY, depth: THICK }),
  piece('wall_2m', 'Wall 2 m', 'box', { width: 200, height: STORY, depth: THICK }),
  piece('wall_3m', 'Wall 3 m', 'box', { width: STORY, height: STORY, depth: THICK }),
  piece('wall_4m', 'Wall 4 m', 'box', { width: 400, height: STORY, depth: THICK }),
  piece('door_leaf', 'Door Leaf', 'box', { width: DOOR_W, height: DOOR_H, depth: THICK }),
  piece('doorway_roman', 'Roman Doorway', 'arch', {
    width: DOOR_OUTER_W,
    height: DOOR_H + DOOR_RISE_ROMAN + THICK,
    depth: THICK,
    thickness: THICK,
    rise: DOOR_RISE_ROMAN,
    archType: 'roman',
    segments: 16,
  }),
  piece('doorway_gothic', 'Gothic Doorway', 'arch', {
    width: DOOR_OUTER_W,
    height: DOOR_H + DOOR_RISE_GOTHIC + THICK,
    depth: THICK,
    thickness: THICK,
    rise: DOOR_RISE_GOTHIC,
    archType: 'gothic',
    segments: 16,
  }),
  piece('door_lintel', 'Door Lintel', 'box', { width: DOOR_OUTER_W, height: 40, depth: THICK }),
  piece('window_jamb', 'Window Jamb', 'box', { width: THICK, height: WINDOW_H, depth: THICK }),
  piece('window_sill', 'Window Sill', 'box', { width: WINDOW_W + THICK * 2, height: THICK, depth: THICK }),
  piece('window_header', 'Window Header', 'box', { width: WINDOW_W + THICK * 2, height: THICK, depth: THICK }),
  piece('post_square', 'Square Post', 'box', { width: THICK, height: STORY, depth: THICK }),
  piece('column_round', 'Round Column', 'cylinder', { radius: THICK / 2, height: STORY, segments: 32 }),
  piece('floor_3m', 'Floor 3 m', 'box', { width: STORY, height: THICK, depth: STORY }),
  piece('floor_4m', 'Floor 4 m', 'box', { width: 400, height: THICK, depth: 400 }),
  piece('ceiling_3m', 'Ceiling 3 m', 'box', { width: STORY, height: THICK, depth: STORY }),
  piece('corner_3m', 'Corner 3 m', 'corner', { legA: STORY, height: STORY, legB: STORY, thickness: THICK }),
  piece('beam_3m', 'Beam 3 m', 'box', { width: STORY, height: THICK, depth: THICK }),
  piece('ramp_2m', 'Ramp 2 m', 'ramp', { width: 200, rise: STORY, length: 600 }),
  piece('roof_wedge', 'Roof Wedge', 'wedge', { width: STORY, height: 150, depth: STORY }),
]);

export function starterPieceErrors(entry) {
  return validateShapeParams(entry.shape, normalizeShapeParams(entry.shape, entry.params));
}

/** Draft-list rows for the starter kit. Names stay as authored, not automatic. */
export function starterPiecePartials() {
  return STARTER_PIECES.map((entry) => ({
    shape: entry.shape,
    params: entry.params,
    autoName: false,
    name: entry.name,
    grid: STARTER_GRID,
    exports: [{ prefabId: entry.id, folder: STARTER_PIECE_FOLDER }],
  }));
}
