/**
 * Snap-helper vertex lists for the Level Editor.
 * Authored Brush / ConvexBrush lists live in geometry; live-mesh lists are collected in runtime.
 */

export {
  actorHasSnapVertices,
  authoredSnapVerticesWorld,
  brushBoxCornersLocal,
  convexBrushLocalVertices,
  weldUniquePoints,
  SNAP_NEARBY_RADIUS_PX,
  SNAP_MAX_CAMERA_DISTANCE_M,
  SNAP_WELD_EPS,
} from '../../geometry/snapVertices.js';
