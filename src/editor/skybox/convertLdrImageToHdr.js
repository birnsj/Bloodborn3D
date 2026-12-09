/**
 * Browser helper: load a PNG/JPG URL, inverse-tonemap to Radiance HDR bytes.
 */
import {
  LDR_TO_HDR_STRENGTH_DEFAULT,
  encodeRadianceHdrFromRgba8,
} from '../../skybox/ldrToHdr.js';

const MAX_WIDTH = 4096;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for HDR convert'));
    img.src = url;
  });
}

/**
 * @param {string} url
 * @param {{ strength?: number }} [options]
 * @returns {Promise<{ buffer: Uint8Array, width: number, height: number, fileName: string }>}
 */
export async function convertLdrImageUrlToHdr(url, options = {}) {
  const img = await loadImage(url);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!(srcW > 0) || !(srcH > 0)) {
    throw new Error('Image has no size');
  }

  let width = srcW;
  let height = srcH;
  if (width > MAX_WIDTH) {
    const scale = MAX_WIDTH / width;
    width = MAX_WIDTH;
    height = Math.max(1, Math.round(srcH * scale));
  }
  if (width < 8) {
    throw new Error('Image is too narrow to encode as HDR (need width ≥ 8)');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not create canvas for HDR convert');
  ctx.drawImage(img, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);

  const buffer = encodeRadianceHdrFromRgba8(data, width, height, {
    strength: options.strength ?? LDR_TO_HDR_STRENGTH_DEFAULT,
  });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return {
    buffer,
    width,
    height,
    fileName: `Converted sky ${stamp}.hdr`,
  };
}
