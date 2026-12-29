/**
 * HDR/EXR thumbnails. Browsers cannot draw those files in an <img>, so the
 * editor decodes them with Three's loaders and tone-maps a small PNG preview.
 * Catalog URLs stay the original asset path; only the displayed image changes.
 */

import {
  DataUtils,
  FloatType,
  HalfFloatType,
  RedFormat,
  RGFormat,
  RGBFormat,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

export const HDR_THUMBNAIL_MAX_EDGE = 128;

const hdrLoader = new HDRLoader().setDataType(FloatType);
const exrLoader = new EXRLoader().setDataType(FloatType);

const pending = new Map();
const ready = new Map();
const queue = [];
let active = 0;
let cacheGeneration = 0;
const MAX_CONCURRENT = 2;

/** Drop decoded HDR/EXR thumbnails. In-flight decodes from the previous project are ignored. */
export function clearHdrThumbnailCache() {
  cacheGeneration += 1;
  pending.clear();
  ready.clear();
}

/** True when `url` points at a Radiance HDR or OpenEXR file. */
export function isHdrThumbnailUrl(url) {
  const path = String(url || '').split(/[?#]/)[0].toLowerCase();
  return path.endsWith('.hdr') || path.endsWith('.exr');
}

function channelCount(format) {
  if (format === RedFormat) return 1;
  if (format === RGFormat) return 2;
  if (format === RGBFormat) return 3;
  return 4;
}

function readChannel(data, index, type) {
  const value = type === HalfFloatType ? DataUtils.fromHalfFloat(data[index]) : Number(data[index]);
  return Number.isFinite(value) ? value : 0;
}

function linearToSrgb8(linear) {
  const x = Math.min(1, Math.max(0, linear));
  const srgb = x <= 0.0031308 ? 12.92 * x : 1.055 * (x ** (1 / 2.4)) - 0.055;
  return Math.round(srgb * 255);
}

/**
 * Downsample a parsed HDR/EXR and tone-map it to 8-bit RGBA.
 * Auto exposure uses the 95th-percentile luminance so night maps stay readable.
 * `flipY` true means row 0 is the visual top (HDR / image convention).
 */
export function toneMapHdrToRgba(parsed, maxEdge = HDR_THUMBNAIL_MAX_EDGE) {
  const width = Math.floor(Number(parsed?.width) || 0);
  const height = Math.floor(Number(parsed?.height) || 0);
  const data = parsed?.data;
  if (!(width > 0) || !(height > 0) || !data) return null;

  const stride = channelCount(parsed.format);
  const type = parsed.type ?? FloatType;
  const topFirst = parsed.flipY === true;
  const edge = Math.max(1, Math.floor(Number(maxEdge) || HDR_THUMBNAIL_MAX_EDGE));
  const scale = Math.min(1, edge / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  const linear = new Float32Array(outW * outH * 3);
  const luma = new Float32Array(outW * outH);

  for (let y = 0; y < outH; y += 1) {
    const srcYUnflipped = Math.min(height - 1, Math.floor(((y + 0.5) * height) / outH));
    const srcY = topFirst ? srcYUnflipped : (height - 1 - srcYUnflipped);
    for (let x = 0; x < outW; x += 1) {
      const srcX = Math.min(width - 1, Math.floor(((x + 0.5) * width) / outW));
      const i = (srcY * width + srcX) * stride;
      const r = Math.max(0, readChannel(data, i, type));
      const g = stride > 1 ? Math.max(0, readChannel(data, i + 1, type)) : r;
      const b = stride > 2 ? Math.max(0, readChannel(data, i + 2, type)) : r;
      const o = y * outW + x;
      linear[o * 3] = r;
      linear[o * 3 + 1] = g;
      linear[o * 3 + 2] = b;
      luma[o] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
  }

  const ranked = Array.from(luma).sort((a, b) => a - b);
  const white = Math.max(ranked[Math.min(ranked.length - 1, Math.floor(ranked.length * 0.95))] || 0, 1e-4);
  const exposure = 1 / white;
  const rgba = new Uint8ClampedArray(outW * outH * 4);

  for (let i = 0; i < outW * outH; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      const mapped = linear[i * 3 + c] * exposure;
      rgba[i * 4 + c] = linearToSrgb8(mapped / (1 + mapped));
    }
    rgba[i * 4 + 3] = 255;
  }

  return { width: outW, height: outH, data: rgba };
}

/** Parse an HDR or EXR ArrayBuffer to Three's texture data (float, 4 channels for HDR). */
export function parseEnvironmentMapBuffer(buffer, url) {
  const path = String(url || '').split(/[?#]/)[0].toLowerCase();
  const loader = path.endsWith('.exr') ? exrLoader : hdrLoader;
  return loader.parse(buffer);
}

function rgbaToPngDataUrl(width, height, rgba) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function') return null;
  const image = ctx.createImageData(width, height);
  image.data.set(rgba);
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function pumpQueue() {
  while (active < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    active += 1;
    Promise.resolve()
      .then(job)
      .finally(() => {
        active -= 1;
        pumpQueue();
      });
  }
}

function enqueue(job) {
  return new Promise((resolve, reject) => {
    queue.push(() => Promise.resolve().then(job).then(resolve, reject));
    pumpQueue();
  });
}

async function decodeHdrThumbnail(url) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const buffer = await response.arrayBuffer();
  const parsed = parseEnvironmentMapBuffer(buffer, url);
  const thumb = toneMapHdrToRgba(parsed);
  if (!thumb) return null;
  return rgbaToPngDataUrl(thumb.width, thumb.height, thumb.data);
}

/** Cached data URL if this HDR/EXR has already been decoded in this session. */
export function peekHdrThumbnail(url) {
  return ready.get(url) || null;
}

/**
 * Decode an HDR/EXR URL to a PNG data URL. Resolves null when the file cannot
 * be drawn. Failures are not cached, so a later remount can retry.
 */
export function loadHdrThumbnail(url) {
  if (!url || !isHdrThumbnailUrl(url)) return Promise.resolve(null);
  const cached = ready.get(url);
  if (cached) return Promise.resolve(cached);
  const inflight = pending.get(url);
  if (inflight) return inflight;

  const generation = cacheGeneration;
  const task = enqueue(() => decodeHdrThumbnail(url))
    .then((dataUrl) => {
      if (generation !== cacheGeneration) return dataUrl || null;
      pending.delete(url);
      if (dataUrl) ready.set(url, dataUrl);
      return dataUrl || null;
    })
    .catch(() => {
      if (generation === cacheGeneration) pending.delete(url);
      return null;
    });
  pending.set(url, task);
  return task;
}
