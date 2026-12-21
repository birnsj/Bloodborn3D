/**
 * Provider-independent generation frame helpers.
 * Pixel sizes follow the Nano Banana / OpenArt 1K·2K·4K aspect table when known;
 * otherwise fall back to a proportional scale from the resolution base.
 */

/** @type {Record<string, Record<string, [number, number]>>} */
export const GENERATION_PIXEL_TABLE = Object.freeze({
  '1K': Object.freeze({
    '1:1': [1024, 1024],
    '2:3': [848, 1264],
    '3:2': [1264, 848],
    '3:4': [896, 1200],
    '4:3': [1200, 896],
    '4:5': [928, 1152],
    '5:4': [1152, 928],
    '9:16': [768, 1376],
    '16:9': [1376, 768],
    '21:9': [1584, 672],
  }),
  '2K': Object.freeze({
    '1:1': [2048, 2048],
    '2:3': [1696, 2528],
    '3:2': [2528, 1696],
    '3:4': [1792, 2400],
    '4:3': [2400, 1792],
    '4:5': [1856, 2304],
    '5:4': [2304, 1856],
    '9:16': [1536, 2752],
    '16:9': [2752, 1536],
    '21:9': [3168, 1344],
  }),
  '4K': Object.freeze({
    '1:1': [4096, 4096],
    '2:3': [3392, 5056],
    '3:2': [5056, 3392],
    '3:4': [3584, 4800],
    '4:3': [4800, 3584],
    '4:5': [3712, 4608],
    '5:4': [4608, 3712],
    '9:16': [3072, 5504],
    '16:9': [5504, 3072],
    '21:9': [6336, 2688],
  }),
});

const RESOLUTION_BASE = Object.freeze({
  '0.5K': 512,
  '512': 512,
  '1K': 1024,
  '1.5K': 1536,
  '2K': 2048,
  '3K': 3072,
  '4K': 4096,
  '8K': 8192,
});

/**
 * Image models spell the same tier as `1K`, `1k`, or `768sq`.
 * Video names such as `720p` stay unchanged and are not passed through here.
 */
export function normalizeImageResolutionKey(resolution = '1K') {
  const raw = String(resolution || '1K').trim();
  if (!raw) return '1K';
  if (/^768\s*sq$/i.test(raw)) return '768sq';
  const k = raw.match(/^(\d+(?:\.\d+)?)\s*k$/i);
  if (!k) return raw;
  const n = Number(k[1]);
  if (!(n > 0)) return raw;
  return `${stripTrailingZero(n)}K`;
}

const VIDEO_SHORT_SIDE_RE = /^(\d{3,4})p$/i;

/** Video codecs want even dimensions. */
function evenPixels(n) {
  return Math.max(2, Math.round(n / 2) * 2);
}

export function parseAspectRatio(aspectRatio = '1:1') {
  const raw = String(aspectRatio || '1:1').trim();
  const m = raw.match(/^(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)$/i);
  if (!m) return { w: 1, h: 1, label: '1:1' };
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!(w > 0) || !(h > 0)) return { w: 1, h: 1, label: '1:1' };
  return { w, h, label: `${stripTrailingZero(w)}:${stripTrailingZero(h)}` };
}

function stripTrailingZero(n) {
  return Number.isInteger(n) ? String(n) : String(n);
}

/**
 * Resolve output pixel size from generation settings.
 * Prefers explicit width/height, then known table, then proportional fallback.
 */
export function resolveGenerationPixelSize({
  aspectRatio = '1:1',
  resolution = '1K',
  width = null,
  height = null,
  media = 'image',
} = {}) {
  const wNum = Number(width);
  const hNum = Number(height);
  if (Number.isFinite(wNum) && wNum > 0 && Number.isFinite(hNum) && hNum > 0) {
    return {
      width: Math.round(wNum),
      height: Math.round(hNum),
      aspectLabel: `${Math.round(wNum)}:${Math.round(hNum)}`,
      resolution: String(resolution || ''),
      source: 'explicit',
    };
  }

  // A video with no resolution (the model has none, or it is not chosen yet) has no size to show.
  const isVideo = media === 'video';
  const rawRes = String(resolution || (isVideo ? '' : '1K'));
  const resKey = isVideo ? rawRes : normalizeImageResolutionKey(rawRes);
  const aspect = parseAspectRatio(aspectRatio);
  // The image table is for image models only; a video "4K" is not 5504×3072.
  const tableHit = isVideo ? undefined : GENERATION_PIXEL_TABLE[resKey]?.[aspect.label];
  if (tableHit) {
    return {
      width: tableHit[0],
      height: tableHit[1],
      aspectLabel: aspect.label,
      resolution: resKey,
      source: 'table',
    };
  }

  if (!isVideo && resKey === '768sq') {
    return {
      width: 768,
      height: 768,
      aspectLabel: '1:1',
      resolution: resKey,
      source: 'table',
    };
  }

  // Video resolutions are named by their short side (720p = 720 px tall at 16:9, 1080p = 1920×1080),
  // so they must not fall through to the 1024 image base.
  const video = resKey.match(VIDEO_SHORT_SIDE_RE);
  if (video) {
    const scale = Number(video[1]) / Math.min(aspect.w, aspect.h);
    return {
      width: evenPixels(aspect.w * scale),
      height: evenPixels(aspect.h * scale),
      aspectLabel: aspect.label,
      resolution: resKey,
      source: 'video',
    };
  }

  // Named video tiers (std, pro, hd, 4k, ...) do not say their pixel size. Keep the aspect
  // shape for the preview and do not invent pixels from the image base.
  if (isVideo) {
    return {
      width: aspect.w,
      height: aspect.h,
      aspectLabel: aspect.label,
      resolution: resKey,
      source: 'unknown',
    };
  }

  const base = RESOLUTION_BASE[resKey] || 1024;
  // Fit the longer side to the resolution base (matches 1:1 table behavior).
  const long = Math.max(aspect.w, aspect.h);
  const scale = base / long;
  return {
    width: Math.max(1, Math.round(aspect.w * scale)),
    height: Math.max(1, Math.round(aspect.h * scale)),
    aspectLabel: aspect.label,
    resolution: resKey,
    source: 'fallback',
  };
}

export function describeTilingDirection({ tileHorizontal = false, tileVertical = false } = {}) {
  const h = Boolean(tileHorizontal);
  const v = Boolean(tileVertical);
  if (h && v) return 'Tiles horizontally and vertically';
  if (h) return 'Tiles horizontally';
  if (v) return 'Tiles vertically';
  return 'No tiling';
}
