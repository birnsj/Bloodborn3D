/**
 * Crop box geometry for the Edit Image dialog. Rectangles are fractions (0..1) of the oriented
 * image, so the maths is independent of how large the preview is drawn.
 */
import { MIN_CROP_FRACTION } from './imageEditRecipe.js';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const FULL_RECT = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });

/** Slide the box; it stops at the image edge instead of shrinking. */
export function moveCrop(rect, dx, dy) {
  return {
    x: clamp(rect.x + dx, 0, 1 - rect.w),
    y: clamp(rect.y + dy, 0, 1 - rect.h),
    w: rect.w,
    h: rect.h,
  };
}

/**
 * Drag one corner ('nw' | 'ne' | 'sw' | 'se'); the opposite corner stays put.
 * `aspect` (pixel width / height) locks the shape; `imgAspect` is the oriented image's width / height,
 * needed because the fractions are of different pixel lengths.
 */
export function resizeCrop(rect, corner, dx, dy, { aspect = null, imgAspect = 1, min = MIN_CROP_FRACTION } = {}) {
  const left = corner.includes('w');
  const top = corner.includes('n');
  const ax = left ? rect.x + rect.w : rect.x;
  const ay = top ? rect.y + rect.h : rect.y;
  const px = clamp((left ? rect.x : rect.x + rect.w) + dx, 0, 1);
  const py = clamp((top ? rect.y : rect.y + rect.h) + dy, 0, 1);

  let w = Math.max(min, left ? ax - px : px - ax);
  let h = Math.max(min, top ? ay - py : py - ay);
  const maxW = left ? ax : 1 - ax;
  const maxH = top ? ay : 1 - ay;

  if (aspect && aspect > 0) {
    // Follow whichever side the pointer pulled further, then make the other match.
    const hForW = (ww) => (ww * imgAspect) / aspect;
    const wForH = (hh) => (hh * aspect) / imgAspect;
    if (wForH(h) > w) w = wForH(h);
    else h = hForW(w);
    const fit = Math.min(1, maxW / w, maxH / h);
    w *= fit;
    h *= fit;
  } else {
    w = Math.min(w, maxW);
    h = Math.min(h, maxH);
  }

  return { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h };
}

export const CROP_CORNERS = Object.freeze(['nw', 'ne', 'sw', 'se']);
