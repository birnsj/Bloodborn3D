/**
 * Zoom and pan of the Edit Image preview. Pure: no DOM.
 *
 * The view is `{ zoom, x, y }` applied to the picture frame as `translate(x, y) scale(zoom)` around the
 * frame's centre. `zoom` 1 is "fit the stage"; `anchor` points are in screen pixels measured from the
 * stage centre, which is where the unscaled frame is centred.
 */

export const VIEW_ZOOM_MIN = 0.25;
export const VIEW_ZOOM_MAX = 16;
export const DEFAULT_VIEW = Object.freeze({ zoom: 1, x: 0, y: 0 });

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function clampZoom(zoom) {
  const z = Number(zoom);
  if (!Number.isFinite(z) || z <= 0) return 1;
  return clamp(Math.round(z * 1000) / 1000, VIEW_ZOOM_MIN, VIEW_ZOOM_MAX);
}

/** Change the zoom while the picture point under `anchor` stays under it. */
export function zoomAbout(view, nextZoom, anchor = { x: 0, y: 0 }) {
  const zoom = clampZoom(nextZoom);
  const k = zoom / view.zoom;
  return {
    zoom,
    x: anchor.x - (anchor.x - view.x) * k,
    y: anchor.y - (anchor.y - view.y) * k,
  };
}

/** Mouse-wheel zoom: smooth, and the same for a trackpad's small steps and a wheel's big ones. */
export function wheelZoom(view, deltaY, anchor) {
  return zoomAbout(view, view.zoom * Math.exp(-deltaY * 0.0015), anchor);
}

/**
 * Keep at least `keep` screen pixels of the picture on the stage, so it cannot be dragged away.
 * @param {{ zoom: number, x: number, y: number }} view
 * @param {{ width: number, height: number }} frame the picture frame at zoom 1
 * @param {{ w: number, h: number }} stage
 */
export function clampPan(view, frame, stage, keep = 48) {
  const maxX = Math.max(0, (frame.width * view.zoom + stage.w) / 2 - keep);
  const maxY = Math.max(0, (frame.height * view.zoom + stage.h) / 2 - keep);
  return { ...view, x: clamp(view.x, -maxX, maxX), y: clamp(view.y, -maxY, maxY) };
}

/** The zoom at which one picture pixel is one screen pixel (the picture is `fitWidth` wide at zoom 1). */
export function actualSizeZoom(realWidth, fitWidth) {
  if (!(realWidth > 0) || !(fitWidth > 0)) return 1;
  return clampZoom(realWidth / fitWidth);
}

/** Zoom as a percentage of the picture's real pixels (100 = one picture pixel per screen pixel). */
export function zoomPercent(realWidth, fitWidth, zoom) {
  if (!(realWidth > 0) || !(fitWidth > 0)) return Math.round(zoom * 100);
  return Math.round(((fitWidth * zoom) / realWidth) * 100);
}

/**
 * How many pixels wide the preview picture should be drawn so it stays sharp at this zoom.
 * Three steps, so zooming does not rebuild the preview on every wheel notch.
 */
export function previewEdgeFor(neededPx) {
  if (!(neededPx > 1400)) return 1400;
  if (neededPx <= 2800) return 2800;
  return 4096;
}

/** Slider position is the zoom's log2, so each step feels the same at 25% and at 1600%. */
export const ZOOM_SLIDER_MIN = Math.log2(VIEW_ZOOM_MIN);
export const ZOOM_SLIDER_MAX = Math.log2(VIEW_ZOOM_MAX);
export const zoomToSlider = (zoom) => Math.log2(clampZoom(zoom));
export const sliderToZoom = (value) => clampZoom(2 ** Number(value));
