/**
 * Normalized 0..1 region corners for Project Art Select / Edit Region.
 * Corner order is clockwise from the top-left: nw, ne, se, sw.
 */

export const REGION_CORNER_IDS = Object.freeze(['nw', 'ne', 'se', 'sw']);

const clamp01 = (n) => Math.min(1, Math.max(0, Number(n) || 0));

function point(raw) {
  return { x: clamp01(raw?.x), y: clamp01(raw?.y) };
}

/** Four corners of an axis-aligned normalized rectangle. */
export function rectangleCorners(region) {
  const x = clamp01(region?.x);
  const y = clamp01(region?.y);
  const width = Math.min(clamp01(region?.width), 1 - x);
  const height = Math.min(clamp01(region?.height), 1 - y);
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

export function normalizeCorners(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  return raw.map(point);
}

export function boundsFromCorners(corners) {
  const pts = normalizeCorners(corners);
  if (!pts) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(...xs) - x,
    height: Math.max(...ys) - y,
  };
}

/** Corners of a stored region: explicit quad, otherwise the rectangle. */
export function regionCorners(region) {
  return normalizeCorners(region?.corners) || rectangleCorners(region);
}

function nearly(a, b, eps) {
  return Math.abs(a - b) <= eps;
}

/** True when the four corners leave the axis-aligned rectangle. */
export function regionIsSkewed(region, eps = 0.0015) {
  const corners = normalizeCorners(region?.corners);
  if (!corners) return false;
  const rect = rectangleCorners(boundsFromCorners(corners) || region);
  return corners.some((corner, i) => (
    !nearly(corner.x, rect[i].x, eps) || !nearly(corner.y, rect[i].y, eps)
  ));
}

/**
 * Move one corner and keep x/y/width/height as the axis-aligned bounds.
 * Returns the same region when the move would collapse the bounds.
 */
export function regionWithMovedCorner(region, index, nextPoint, minSize = 0.01) {
  if (!region || index < 0 || index > 3) return region;
  const corners = regionCorners(region).map((corner, i) => (
    i === index ? point(nextPoint) : corner
  ));
  const bounds = boundsFromCorners(corners);
  if (!bounds || bounds.width < minSize || bounds.height < minSize) return region;
  return {
    ...region,
    ...bounds,
    corners,
  };
}

export function pixelCorners(region, naturalWidth, naturalHeight) {
  const nw = Math.max(1, Number(naturalWidth) || 1);
  const nh = Math.max(1, Number(naturalHeight) || 1);
  return regionCorners(region).map((corner) => ({
    x: corner.x * nw,
    y: corner.y * nh,
  }));
}

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Output rectangle size that follows the longer opposite edges of the quad. */
export function warpOutputSize(corners, maxSide = 2048) {
  const pts = corners || [];
  if (pts.length !== 4) return { width: 1, height: 1 };
  const width = Math.max(1, Math.round(Math.max(dist(pts[0], pts[1]), dist(pts[3], pts[2]))));
  const height = Math.max(1, Math.round(Math.max(dist(pts[0], pts[3]), dist(pts[1], pts[2]))));
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
