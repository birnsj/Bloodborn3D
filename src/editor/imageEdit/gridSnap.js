/**
 * Pixel-grid snapping for the Edit Image crop box and Select Region. Pure: rectangles are fractions
 * (0..1) of the oriented image like everything in cropGeometry.js, and `W` / `H` are that image's real
 * pixel size, so a grid of 32 means 32 pixels of the picture, not of the screen.
 */
import { MIN_CROP_FRACTION } from './imageEditRecipe.js';

/** Grid sizes in picture pixels (powers of two, the sizes textures are built on). */
export const GRID_SIZES = Object.freeze([8, 16, 32, 64, 128, 256]);
export const DEFAULT_GRID = 32;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Nearest grid line to `v` (pixels). The far edge of the picture counts as a line too, so a box can
 * always reach the edge even when the picture is not a multiple of the grid.
 */
export function nearestLine(v, grid, total) {
  const onGrid = clamp(Math.round(v / grid) * grid, 0, total);
  return Math.abs(total - v) < Math.abs(onGrid - v) ? total : onGrid;
}

/** Snap a point (fractions) to the nearest grid crossing. */
export function snapPoint(p, grid, W, H) {
  if (!(grid > 0)) return p;
  return { x: nearestLine(p.x * W, grid, W) / W, y: nearestLine(p.y * H, grid, H) / H };
}

/** Snap whichever edge of a span (start, length as fractions) is closest to a grid line. */
function snapSpan(start, len, total, grid) {
  const startPx = start * total;
  const endPx = (start + len) * total;
  const dStart = nearestLine(startPx, grid, total) - startPx;
  const dEnd = nearestLine(endPx, grid, total) - endPx;
  const delta = Math.abs(dStart) <= Math.abs(dEnd) ? dStart : dEnd;
  return clamp((startPx + delta) / total, 0, 1 - len);
}

/** A box being moved: the size stays, and the nearer of its left/right and top/bottom edges snaps. */
export function snapMoveRect(rect, grid, W, H) {
  if (!(grid > 0)) return rect;
  return {
    x: snapSpan(rect.x, rect.w, W, grid),
    y: snapSpan(rect.y, rect.h, H, grid),
    w: rect.w,
    h: rect.h,
  };
}

/**
 * A box being resized from `corner` ('nw' | 'ne' | 'sw' | 'se'); the opposite corner stays put.
 * Free shape: the corner being dragged snaps to a grid crossing. Locked shape (`aspect` set): the
 * width snaps to a multiple of the grid and the height follows, so the shape is never bent.
 */
export function snapResizedRect(next, corner, grid, W, H, { aspect = null } = {}) {
  if (!(grid > 0)) return next;
  const left = corner.includes('w');
  const top = corner.includes('n');
  const ax = left ? next.x + next.w : next.x;
  const ay = top ? next.y + next.h : next.y;
  let { w, h } = next;

  if (aspect > 0) {
    const widthPx = next.w * W;
    const f = Math.max(grid, Math.round(widthPx / grid) * grid) / widthPx;
    w = next.w * f;
    h = next.h * f;
    const fit = Math.min(1, (left ? ax : 1 - ax) / w, (top ? ay : 1 - ay) / h);
    w *= fit;
    h *= fit;
  } else {
    const sx = nearestLine((left ? next.x : next.x + next.w) * W, grid, W) / W;
    const sy = nearestLine((top ? next.y : next.y + next.h) * H, grid, H) / H;
    const nw = Math.abs(sx - ax);
    const nh = Math.abs(sy - ay);
    // Keep the dragged edge on its own side of the anchor and the box above its minimum size.
    if (nw >= MIN_CROP_FRACTION && (left ? sx <= ax : sx >= ax)) w = nw;
    if (nh >= MIN_CROP_FRACTION && (top ? sy <= ay : sy >= ay)) h = nh;
  }
  return { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h };
}

/** On-screen size of one grid cell, to skip drawing lines that would be a grey smear. */
export function gridCellScreenPx(grid, realWidth, shownWidth) {
  if (!(grid > 0) || !(realWidth > 0)) return 0;
  return (grid * shownWidth) / realWidth;
}
