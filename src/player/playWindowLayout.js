/**
 * Layout helpers for fixed-resolution Play windows.
 * Never upscales past the target size unless fillWindow is true (Full).
 * When the shell already matches the preset, fill that window (it *is* the resolution).
 */

import { playWindowClientMatches } from './playWindowSize.js';

/**
 * @param {number} shellW
 * @param {number} shellH
 * @param {number} targetW
 * @param {number} targetH
 * @param {{ fillWindow?: boolean }} [opts]
 */
export function layoutPlayWindowFrame(shellW, shellH, targetW, targetH, opts = {}) {
  const sw = Math.max(1, Math.round(Number(shellW) || 1));
  const sh = Math.max(1, Math.round(Number(shellH) || 1));
  const tw = Math.max(1, Math.round(Number(targetW) || sw));
  const th = Math.max(1, Math.round(Number(targetH) || sh));

  if (opts.fillWindow) {
    return {
      left: 0,
      top: 0,
      width: sw,
      height: sh,
      bufferWidth: sw,
      bufferHeight: sh,
      scaled: false,
      fillWindow: true,
    };
  }

  // Popup client area already equals the preset — fill it; do not letterbox a
  // "1080 box inside a larger black shell" look that reads as broken Full.
  if (playWindowClientMatches(sw, sh, tw, th)) {
    return {
      left: 0,
      top: 0,
      width: sw,
      height: sh,
      bufferWidth: tw,
      bufferHeight: th,
      scaled: false,
      fillWindow: false,
    };
  }

  // Fit inside the shell without upscaling past the authored resolution.
  const scale = Math.min(1, sw / tw, sh / th);
  const width = Math.max(1, Math.round(tw * scale));
  const height = Math.max(1, Math.round(th * scale));
  return {
    left: Math.round((sw - width) / 2),
    top: Math.round((sh - height) / 2),
    width,
    height,
    // Keep the render buffer at the target when we fit; only shrink the buffer
    // when the OS window is smaller than the preset.
    bufferWidth: scale < 0.999 ? width : tw,
    bufferHeight: scale < 0.999 ? height : th,
    scaled: scale < 0.999,
    fillWindow: false,
  };
}

/**
 * Position the canvas for a fixed Play frame.
 * @param {HTMLCanvasElement|null} canvas
 * @param {ReturnType<typeof layoutPlayWindowFrame>} frame
 */
export function applyPlayWindowCanvasFrame(canvas, frame) {
  if (!canvas || !frame) return;
  if (frame.fillWindow) {
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.right = '';
    canvas.style.bottom = '';
    canvas.style.position = 'absolute';
    return;
  }
  canvas.style.position = 'absolute';
  canvas.style.left = `${frame.left}px`;
  canvas.style.top = `${frame.top}px`;
  canvas.style.width = `${frame.width}px`;
  canvas.style.height = `${frame.height}px`;
  canvas.style.right = 'auto';
  canvas.style.bottom = 'auto';
}
