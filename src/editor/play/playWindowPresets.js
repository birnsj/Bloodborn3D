/**
 * Play window sizes (aspect / resolution).
 * Full = Play inside the editor viewport. Fixed sizes open a separate browser window.
 * Monitor = popup sized to the real display (e.g. ×1600), not a 1080 stand-in.
 */

export const PLAY_WINDOW_FULL_ID = 'full';
export const PLAY_WINDOW_MONITOR_ID = 'monitor';
export const PLAY_WINDOW_CUSTOM_ID = 'custom';

/** Built-in Play window presets (null size = play in the editor viewport / special). */
export const PLAY_WINDOW_PRESETS = Object.freeze([
  Object.freeze({
    id: PLAY_WINDOW_FULL_ID,
    label: 'In Editor · Full',
    width: null,
    height: null,
  }),
  Object.freeze({
    id: PLAY_WINDOW_MONITOR_ID,
    label: 'This monitor',
    width: null,
    height: null,
  }),
  Object.freeze({
    id: '16x9_1080',
    label: '16:9 · 1920×1080',
    width: 1920,
    height: 1080,
  }),
  Object.freeze({
    id: '16x9_720',
    label: '16:9 · 1280×720',
    width: 1280,
    height: 720,
  }),
  Object.freeze({
    id: '16x9_480',
    label: '16:9 · 854×480',
    width: 854,
    height: 480,
  }),
  Object.freeze({
    id: '16x10_1600',
    label: '16:10 · 2560×1600',
    width: 2560,
    height: 1600,
  }),
  Object.freeze({
    id: '16x10_1200',
    label: '16:10 · 1920×1200',
    width: 1920,
    height: 1200,
  }),
  Object.freeze({
    id: '4x3_768',
    label: '4:3 · 1024×768',
    width: 1024,
    height: 768,
  }),
  Object.freeze({
    id: '21x9_1080',
    label: '21:9 · 2560×1080',
    width: 2560,
    height: 1080,
  }),
  Object.freeze({
    id: '1x1_1080',
    label: '1:1 · 1080×1080',
    width: 1080,
    height: 1080,
  }),
  Object.freeze({
    id: '9x16_1080',
    label: '9:16 · 1080×1920',
    width: 1080,
    height: 1920,
  }),
  Object.freeze({
    id: PLAY_WINDOW_CUSTOM_ID,
    label: 'Custom…',
    width: null,
    height: null,
  }),
]);

const PRESET_BY_ID = new Map(PLAY_WINDOW_PRESETS.map((p) => [p.id, p]));

export function findPlayWindowPreset(id) {
  return PRESET_BY_ID.get(String(id || '')) || PRESET_BY_ID.get(PLAY_WINDOW_FULL_ID);
}

export function normalizePlayWindowPresetId(id) {
  const key = String(id || '');
  return PRESET_BY_ID.has(key) ? key : PLAY_WINDOW_FULL_ID;
}

/** Clamp a custom Play resolution (CSS px). */
export function clampPlayWindowSize(width, height) {
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  return {
    width: Number.isFinite(w) ? Math.min(7680, Math.max(320, w)) : 1280,
    height: Number.isFinite(h) ? Math.min(4320, Math.max(240, h)) : 720,
  };
}

/**
 * Native monitor resolution for the This monitor preset.
 * Uses CSS screen size × devicePixelRatio so a 1600-tall panel at 150% DPI
 * reports ~2560×1600 — not the scaled CSS avail size (e.g. 1707×1019).
 * @param {Screen|{width?: number, height?: number, availWidth?: number, availHeight?: number}|null} [screenLike]
 * @param {number} [devicePixelRatio]
 */
export function readMonitorPlaySize(screenLike, devicePixelRatio) {
  const screenRef = screenLike
    || (typeof window !== 'undefined' ? window.screen : null);
  const dprRaw = devicePixelRatio != null
    ? devicePixelRatio
    : (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
  const dpr = Number.isFinite(Number(dprRaw)) && Number(dprRaw) > 0 ? Number(dprRaw) : 1;
  const cssW = Number(screenRef?.width) || Number(screenRef?.availWidth) || 1920;
  const cssH = Number(screenRef?.height) || Number(screenRef?.availHeight) || 1080;
  return clampPlayWindowSize(Math.round(cssW * dpr), Math.round(cssH * dpr));
}

/**
 * Resolve target pixel size for the selected preset.
 * @returns {{ full: boolean, width: number|null, height: number|null, label: string, presetId: string }}
 */
export function resolvePlayWindowTarget(settings = {}, screenLike, devicePixelRatio) {
  const presetId = normalizePlayWindowPresetId(settings.playWindowPresetId);
  const preset = findPlayWindowPreset(presetId);
  if (presetId === PLAY_WINDOW_FULL_ID) {
    return {
      full: true,
      width: null,
      height: null,
      label: preset.label,
      presetId,
    };
  }
  if (presetId === PLAY_WINDOW_MONITOR_ID) {
    const size = readMonitorPlaySize(screenLike, devicePixelRatio);
    return {
      full: false,
      width: size.width,
      height: size.height,
      label: `Monitor · ${size.width}×${size.height}`,
      presetId,
    };
  }
  if (presetId === PLAY_WINDOW_CUSTOM_ID) {
    const size = clampPlayWindowSize(
      settings.playWindowCustomWidth,
      settings.playWindowCustomHeight,
    );
    return {
      full: false,
      width: size.width,
      height: size.height,
      label: `Custom · ${size.width}×${size.height}`,
      presetId,
    };
  }
  return {
    full: false,
    width: preset.width,
    height: preset.height,
    label: preset.label,
    presetId,
  };
}

/**
 * Fit a target rect into the shell (letterbox). Preserves aspect; never upscales
 * past the target when the shell is larger (centered play window).
 * @returns {{ full: boolean, left: number, top: number, width: number, height: number, targetWidth: number, targetHeight: number, scaled: boolean, label: string }}
 */
export function fitPlayWindowInShell(shellWidth, shellHeight, settings = {}) {
  const sw = Math.max(1, Math.round(Number(shellWidth) || 1));
  const sh = Math.max(1, Math.round(Number(shellHeight) || 1));
  const target = resolvePlayWindowTarget(settings);
  if (target.full) {
    return {
      full: true,
      left: 0,
      top: 0,
      width: sw,
      height: sh,
      targetWidth: sw,
      targetHeight: sh,
      scaled: false,
      label: target.label,
    };
  }

  const tw = target.width;
  const th = target.height;
  const scale = Math.min(1, sw / tw, sh / th);
  const width = Math.max(1, Math.round(tw * scale));
  const height = Math.max(1, Math.round(th * scale));
  return {
    full: false,
    left: Math.round((sw - width) / 2),
    top: Math.round((sh - height) / 2),
    width,
    height,
    targetWidth: tw,
    targetHeight: th,
    scaled: scale < 0.999,
    label: target.label,
  };
}

/** Short toolbar label for the current preset. */
export function playWindowToolbarLabel(settings = {}, screenLike, devicePixelRatio) {
  const target = resolvePlayWindowTarget(settings, screenLike, devicePixelRatio);
  if (target.full) return 'Full';
  if (
    target.presetId === PLAY_WINDOW_CUSTOM_ID
    || target.presetId === PLAY_WINDOW_MONITOR_ID
  ) {
    return `${target.width}×${target.height}`;
  }
  const preset = findPlayWindowPreset(target.presetId);
  if (preset?.width && preset?.height) {
    return `${preset.width}×${preset.height}`;
  }
  return target.label;
}

/**
 * Position the viewport canvas for windowed Play (or clear to full-bleed).
 * @param {HTMLCanvasElement|null} canvas
 * @param {ReturnType<typeof fitPlayWindowInShell>|null} frame
 */
export function applyPlayCanvasFrame(canvas, frame) {
  if (!canvas) return;
  if (!frame || frame.full) {
    canvas.style.left = '';
    canvas.style.top = '';
    canvas.style.width = '';
    canvas.style.height = '';
    canvas.style.right = '';
    canvas.style.bottom = '';
    return;
  }
  canvas.style.left = `${frame.left}px`;
  canvas.style.top = `${frame.top}px`;
  canvas.style.width = `${frame.width}px`;
  canvas.style.height = `${frame.height}px`;
  canvas.style.right = 'auto';
  canvas.style.bottom = 'auto';
}
