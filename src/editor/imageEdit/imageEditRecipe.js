/**
 * Image edit recipe: the pure, DOM-free half of "Edit Image".
 *
 * An edit is a small recipe applied to the untouched source, never a chain of destructive steps:
 *   orient (flip, then rotate clockwise) -> crop -> resize -> brightness / contrast / saturation.
 * Crop is stored as fractions of the ORIENTED image so it survives previews at any size.
 * Nothing here knows about canvas, React, or the file system.
 */

export const ADJUST_MIN = -100;
export const ADJUST_MAX = 100;
/** Browsers refuse canvases past about this edge, so refuse before drawing. */
export const MAX_OUTPUT_EDGE = 16384;
export const MIN_CROP_FRACTION = 0.02;

export const DEFAULT_RECIPE = Object.freeze({
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: null,
  resize: null,
  brightness: 0,
  contrast: 0,
  saturation: 0,
});

export const CROP_PRESETS = Object.freeze([
  { id: 'free', label: 'Free', aspect: null },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '4:3', label: '4:3', aspect: 4 / 3 },
  { id: '3:2', label: '3:2', aspect: 3 / 2 },
  { id: '16:9', label: '16:9', aspect: 16 / 9 },
  { id: '2:1', label: '2:1 (sky)', aspect: 2 },
  { id: '3:4', label: '3:4', aspect: 3 / 4 },
  { id: '2:3', label: '2:3', aspect: 2 / 3 },
  { id: '9:16', label: '9:16', aspect: 9 / 16 },
]);

export function cropPresetAspect(id) {
  return CROP_PRESETS.find((p) => p.id === id)?.aspect ?? null;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function finite(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function normalizeRotation(deg) {
  const r = ((Math.round(finite(deg) / 90) * 90) % 360 + 360) % 360;
  return r;
}

function normalizeCrop(crop) {
  if (!crop || typeof crop !== 'object') return null;
  let w = clamp(finite(crop.w, 1), MIN_CROP_FRACTION, 1);
  let h = clamp(finite(crop.h, 1), MIN_CROP_FRACTION, 1);
  const x = clamp(finite(crop.x), 0, 1 - w);
  const y = clamp(finite(crop.y), 0, 1 - h);
  w = Math.min(w, 1 - x);
  h = Math.min(h, 1 - y);
  // A crop that covers everything is no crop.
  if (x === 0 && y === 0 && w === 1 && h === 1) return null;
  return { x, y, w, h };
}

function normalizeResize(resize) {
  if (!resize || typeof resize !== 'object') return null;
  const width = Math.round(finite(resize.width));
  const height = Math.round(finite(resize.height));
  if (width < 1 || height < 1) return null;
  return { width: Math.min(width, MAX_OUTPUT_EDGE), height: Math.min(height, MAX_OUTPUT_EDGE) };
}

export function normalizeRecipe(recipe = {}) {
  const r = recipe || {};
  return {
    rotate: normalizeRotation(r.rotate),
    flipH: r.flipH === true,
    flipV: r.flipV === true,
    crop: normalizeCrop(r.crop),
    resize: normalizeResize(r.resize),
    brightness: clamp(Math.round(finite(r.brightness)), ADJUST_MIN, ADJUST_MAX),
    contrast: clamp(Math.round(finite(r.contrast)), ADJUST_MIN, ADJUST_MAX),
    saturation: clamp(Math.round(finite(r.saturation)), ADJUST_MIN, ADJUST_MAX),
  };
}

export function isIdentityRecipe(recipe) {
  const r = normalizeRecipe(recipe);
  return r.rotate === 0 && !r.flipH && !r.flipV && !r.crop && !r.resize
    && r.brightness === 0 && r.contrast === 0 && r.saturation === 0;
}

/** Size after flip / rotate (a quarter turn swaps the sides). */
export function orientedSize(width, height, rotate = 0) {
  return normalizeRotation(rotate) % 180 === 90
    ? { width: height, height: width }
    : { width, height };
}

/** Crop rectangle in whole pixels of an image `width` x `height` (never empty). */
export function cropPixels(width, height, crop) {
  if (!crop) return { x: 0, y: 0, w: width, h: height };
  const x = clamp(Math.round(crop.x * width), 0, width - 1);
  const y = clamp(Math.round(crop.y * height), 0, height - 1);
  const w = clamp(Math.round(crop.w * width), 1, width - x);
  const h = clamp(Math.round(crop.h * height), 1, height - y);
  return { x, y, w, h };
}

/** Size after orient and crop, before any resize. */
export function croppedSize(srcWidth, srcHeight, recipe) {
  const r = normalizeRecipe(recipe);
  const o = orientedSize(srcWidth, srcHeight, r.rotate);
  const c = cropPixels(o.width, o.height, r.crop);
  return { width: c.w, height: c.h };
}

/** Final pixel size of the saved image. */
export function outputSize(srcWidth, srcHeight, recipe) {
  const r = normalizeRecipe(recipe);
  if (r.resize) return { ...r.resize };
  return croppedSize(srcWidth, srcHeight, r);
}

/** Resize that keeps the cropped aspect ratio when only one side is typed. */
export function resizeKeepingAspect(base, { width = null, height = null }) {
  if (width != null) {
    const w = Math.max(1, Math.round(width));
    return { width: w, height: Math.max(1, Math.round((w * base.height) / base.width)) };
  }
  const h = Math.max(1, Math.round(height));
  return { width: Math.max(1, Math.round((h * base.width) / base.height)), height: h };
}

export function outputTooLarge(size) {
  return size.width > MAX_OUTPUT_EDGE || size.height > MAX_OUTPUT_EDGE;
}

/**
 * Orientation changes drop the crop and resize: both are expressed against the old orientation,
 * so keeping them would silently crop a different part of the picture.
 */
export function rotateRecipe(recipe, quarterTurns) {
  const r = normalizeRecipe(recipe);
  return normalizeRecipe({
    ...r, rotate: r.rotate + quarterTurns * 90, crop: null, resize: null,
  });
}

/**
 * Flip as the user sees it. The recipe flips the source and then rotates it, so after a quarter
 * turn the visible horizontal axis is the source's vertical axis.
 */
export function flipRecipe(recipe, axis) {
  const r = normalizeRecipe(recipe);
  const quarter = r.rotate % 180 === 90;
  const flipSourceH = quarter ? axis === 'v' : axis === 'h';
  return normalizeRecipe({
    ...r,
    flipH: flipSourceH ? !r.flipH : r.flipH,
    flipV: flipSourceH ? r.flipV : !r.flipV,
    crop: null,
    resize: null,
  });
}

/** Largest centred crop of the oriented image with the given pixel aspect (w / h). */
export function cropToAspect(width, height, aspect) {
  if (!aspect || !(aspect > 0)) return null;
  const imgAspect = width / height;
  let w = 1;
  let h = 1;
  if (aspect > imgAspect) h = imgAspect / aspect;
  else w = aspect / imgAspect;
  return normalizeCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
}

/**
 * Brightness, contrast and saturation on RGBA bytes, in place. Each is -100..100 with 0 = no change.
 * Alpha is left alone.
 */
export function applyAdjustments(data, { brightness = 0, contrast = 0, saturation = 0 } = {}) {
  const b = clamp(finite(brightness), ADJUST_MIN, ADJUST_MAX);
  const c = clamp(finite(contrast), ADJUST_MIN, ADJUST_MAX);
  const s = clamp(finite(saturation), ADJUST_MIN, ADJUST_MAX);
  if (b === 0 && c === 0 && s === 0) return data;
  const offset = b * 2.55;
  const c255 = c * 2.55;
  const factor = (259 * (c255 + 255)) / (255 * (259 - c255));
  const sat = 1 + s / 100;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let bl = data[i + 2];
    if (c !== 0) {
      r = factor * (r - 128) + 128;
      g = factor * (g - 128) + 128;
      bl = factor * (bl - 128) + 128;
    }
    r += offset;
    g += offset;
    bl += offset;
    if (s !== 0) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * bl;
      r = gray + (r - gray) * sat;
      g = gray + (g - gray) * sat;
      bl = gray + (bl - gray) * sat;
    }
    // Uint8ClampedArray rounds and clamps on assignment.
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = bl;
  }
  return data;
}

/** Largest size that fits `box` while keeping `w:h` (for the on-screen preview). */
export function fitInside(boxW, boxH, w, h) {
  if (!(boxW > 0) || !(boxH > 0) || !(w > 0) || !(h > 0)) return { width: 0, height: 0 };
  const scale = Math.min(boxW / w, boxH / h);
  return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
}

// --- naming and format -----------------------------------------------------------------------

const EDITED_RE = /\s*\(edited(?: (\d+))?\)\s*$/i;

/** "Stone" -> "Stone (edited)", and editing that again -> "Stone (edited 2)". */
export function editedDisplayName(name) {
  const base = String(name || 'Image').trim() || 'Image';
  const m = EDITED_RE.exec(base);
  if (!m) return `${base} (edited)`;
  const next = (m[1] ? Number(m[1]) : 1) + 1;
  return `${base.replace(EDITED_RE, '')} (edited ${next})`;
}

export function mimeFromFileName(fileName = '') {
  const ext = String(fileName).split(/[?#]/)[0].split('.').pop().toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'avif') return 'image/avif';
  return 'image/png';
}

/** JPEG stays JPEG (it has no alpha to lose); everything else is saved as lossless PNG. */
export function outputMimeFor(sourceMime) {
  return sourceMime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
}

/** A file name for the saved copy: `<base>-edited.<ext>`, safe for the asset importers. */
export function editedFileName(sourceName, outMime) {
  const stem = String(sourceName || 'image')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(EDITED_RE, '')
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-edited$/i, '') || 'image';
  return `${stem}-edited.${outMime === 'image/jpeg' ? 'jpg' : 'png'}`;
}

/**
 * The recipe for one button on the OpenArt image strip. Each press edits the CURRENT staged
 * picture (not the original), so every recipe starts from the default and holds one change.
 * Returns `{ recipe, params }`; `params` is the small summary kept in the staging meta.
 * Throws an Error with a user-readable message when the press would change nothing.
 */
export function stripEditRecipe(op, params = {}, { width, height } = {}) {
  let recipe;
  let summary = {};
  switch (op) {
    case 'rotate-left':
      recipe = rotateRecipe(DEFAULT_RECIPE, -1);
      break;
    case 'rotate-right':
      recipe = rotateRecipe(DEFAULT_RECIPE, 1);
      break;
    case 'flip-horizontal':
      recipe = flipRecipe(DEFAULT_RECIPE, 'h');
      break;
    case 'flip-vertical':
      recipe = flipRecipe(DEFAULT_RECIPE, 'v');
      break;
    case 'crop': {
      const aspect = cropPresetAspect(params.shape);
      if (!aspect) throw new Error('Pick a crop shape first.');
      const crop = cropToAspect(width, height, aspect);
      if (!crop) throw new Error('The picture is already that shape.');
      recipe = normalizeRecipe({ crop });
      summary = { shape: params.shape };
      break;
    }
    case 'resize': {
      const w = Math.round(Number(params.width));
      const h = Math.round(Number(params.height));
      if (!(w >= 1) || !(h >= 1)) throw new Error('Width and height must be at least 1 pixel.');
      if (outputTooLarge({ width: w, height: h })) {
        throw new Error(`The result would be larger than ${MAX_OUTPUT_EDGE}px on a side.`);
      }
      if (w === width && h === height) throw new Error('That is already the size.');
      recipe = normalizeRecipe({ resize: { width: w, height: h } });
      summary = { width: w, height: h };
      break;
    }
    case 'adjust':
      recipe = normalizeRecipe({
        brightness: params.brightness, contrast: params.contrast, saturation: params.saturation,
      });
      summary = {
        brightness: recipe.brightness, contrast: recipe.contrast, saturation: recipe.saturation,
      };
      break;
    default:
      throw new Error(`Unknown image edit: ${op}`);
  }
  if (isIdentityRecipe(recipe)) throw new Error('Nothing to change.');
  return { recipe, params: summary };
}

/** Extensions the browser can decode and the importers accept. */
const EDITABLE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']);

export function isEditableImageName(fileName = '') {
  const ext = String(fileName).split(/[?#]/)[0].split('.').pop().toLowerCase();
  return EDITABLE_EXTS.has(ext);
}
