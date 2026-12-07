/**
 * Upscale choices and rules for the Edit Image window (pure; no React, no browser APIs).
 * The window offers two ways to enlarge the picture it shows: a free local AI upscale
 * (Real-ESRGAN, server side) and a paid OpenArt re-render that is only ever set up, never submitted.
 */
import { MAX_OUTPUT_EDGE } from './imageEditRecipe.js';

/** What the window offers. The model only runs at 4x; a 2x is that 4x result shrunk by half in the browser. */
export const UPSCALE_SCALES = Object.freeze([2, 4]);

/** The one factor the server upscaler runs at (mirrors UPSCALE_SCALES in the Node-only runner). */
export const NATIVE_UPSCALE = 4;

/** Sizes the paid OpenArt re-render can ask for. */
export { RERENDER_TARGETS as PAID_UPSCALE_SIZES } from '../openart/openArtRerender.js';

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

/** "1024×512" -> "2:1"; odd sizes fall back to a two-decimal ratio ("1.47:1"). */
export function pictureRatioLabel(width, height) {
  if (!(width > 0) || !(height > 0)) return '';
  const d = gcd(width, height);
  const w = width / d;
  const h = height / d;
  return w <= 32 && h <= 32 ? `${w}:${h}` : `${(width / height).toFixed(2)}:1`;
}

/**
 * Why the free upscale cannot run now, or null when it can.
 * `upscaler` is the status from the server (`{ ok, error }`) or null while it is still being checked.
 */
export function freeUpscaleBlockedReason({ width, height, scale, upscaler }) {
  if (!upscaler) return 'Checking for the local upscaler…';
  if (!upscaler.ok) return 'The local upscaler is not installed.';
  if (!(width > 0) || !(height > 0)) return 'There is no picture to upscale yet.';
  // Even a 2x is made from the full 4x picture, so that is the size that has to fit.
  if (Math.max(width, height) * Math.max(scale, NATIVE_UPSCALE) > MAX_OUTPUT_EDGE) {
    return `The upscaler works at ${NATIVE_UPSCALE}×, which would be larger than ${MAX_OUTPUT_EDGE}px on a side.`;
  }
  return null;
}

/** The sentence shown after a successful free upscale. */
export function upscaleDoneText(scale, from, to) {
  return `Upscaled ${scale}×: ${from.width}×${from.height} → ${to.width}×${to.height}px. Reset goes back to the original.`;
}

/** The notice shown after the paid upscale is set up (it never says anything was spent). */
export function paidUpscaleNotice(values, notes) {
  const shape = values.aspectRatio || values.aspect_ratio;
  const size = [values.resolution, shape].filter(Boolean).join(', ');
  return [
    `Upscale set up${size ? ` at ${size}` : ''}: Image to image, with this picture as the reference and a "reproduce exactly" prompt.`,
    ...notes,
    'Nothing is spent yet. Press Estimate, then Generate… to run it.',
  ].join(' ');
}
