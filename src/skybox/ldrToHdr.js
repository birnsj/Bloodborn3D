/**
 * LDR (8-bit sRGB) → Radiance RGBE `.hdr` helpers.
 * Inverse tonemap invents highlight range from a painted/AI sky; it is not a real photo HDRI.
 * Plain data only (no Three.js / DOM).
 */

export const LDR_TO_HDR_STRENGTH_MIN = 1;
export const LDR_TO_HDR_STRENGTH_MAX = 12;
export const LDR_TO_HDR_STRENGTH_DEFAULT = 4;

export function clampStrength(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return LDR_TO_HDR_STRENGTH_DEFAULT;
  return Math.min(LDR_TO_HDR_STRENGTH_MAX, Math.max(LDR_TO_HDR_STRENGTH_MIN, n));
}

/** sRGB byte (0–255) → linear float. */
export function srgb8ToLinear(byte) {
  const x = Math.min(255, Math.max(0, Number(byte) || 0)) / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

/**
 * Expand linear LDR toward HDR. `strength` controls how hard highlights bloom
 * (higher = brighter sun/sky peaks, more artificial).
 */
export function inverseTonemapLinear(linear, strength = LDR_TO_HDR_STRENGTH_DEFAULT) {
  const s = clampStrength(strength);
  const x = Math.min(Math.max(Number(linear) || 0, 0), 0.999999);
  // Classic inverse Reinhard shaped by strength: brighter LDR → much brighter HDR.
  const shaped = Math.min(x * (0.35 + 0.65 * (s / LDR_TO_HDR_STRENGTH_DEFAULT)), 0.999999);
  return shaped / (1 - shaped);
}

/** Pack one linear RGB pixel as RGBE (4 bytes). */
export function linearRgbToRgbe(r, g, b) {
  const v = Math.max(r, g, b);
  if (!(v > 1e-32) || !Number.isFinite(v)) return [0, 0, 0, 0];
  const exp = Math.floor(Math.log2(v)) + 1;
  const scale = 2 ** (exp - 8);
  return [
    Math.min(255, Math.max(0, Math.floor(r / scale))),
    Math.min(255, Math.max(0, Math.floor(g / scale))),
    Math.min(255, Math.max(0, Math.floor(b / scale))),
    Math.min(255, Math.max(0, exp + 128)),
  ];
}

function writeRleChannel(out, channel, width) {
  let cur = 0;
  while (cur < width) {
    let runLen = 1;
    while (
      cur + runLen < width
      && runLen < 127
      && channel[cur + runLen] === channel[cur]
    ) {
      runLen += 1;
    }
    if (runLen >= 4) {
      out.push(128 + runLen, channel[cur]);
      cur += runLen;
      continue;
    }
    let dumpEnd = cur;
    while (dumpEnd < width && (dumpEnd - cur) < 128) {
      let peek = 1;
      while (
        dumpEnd + peek < width
        && peek < 127
        && channel[dumpEnd + peek] === channel[dumpEnd]
      ) {
        peek += 1;
      }
      if (peek >= 4) break;
      dumpEnd += 1;
    }
    const dumpLen = Math.max(1, dumpEnd - cur);
    out.push(dumpLen);
    for (let i = 0; i < dumpLen; i += 1) out.push(channel[cur + i]);
    cur += dumpLen;
  }
}

function appendScanline(out, rgbeRow, width) {
  // New-style RLE marker + big-endian width.
  out.push(2, 2, (width >> 8) & 0xff, width & 0xff);
  const planes = [
    new Uint8Array(width),
    new Uint8Array(width),
    new Uint8Array(width),
    new Uint8Array(width),
  ];
  for (let x = 0; x < width; x += 1) {
    const o = x * 4;
    planes[0][x] = rgbeRow[o];
    planes[1][x] = rgbeRow[o + 1];
    planes[2][x] = rgbeRow[o + 2];
    planes[3][x] = rgbeRow[o + 3];
  }
  for (const plane of planes) writeRleChannel(out, plane, width);
}

/**
 * Encode RGBA8 sRGB pixels (row-major) to a Radiance `.hdr` file buffer.
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {{ strength?: number }} [options]
 */
export function encodeRadianceHdrFromRgba8(rgba, width, height, options = {}) {
  const w = Math.floor(Number(width));
  const h = Math.floor(Number(height));
  if (!(w > 0) || !(h > 0)) {
    const err = new Error('HDR encode needs a positive width and height');
    err.code = 'BAD_SIZE';
    throw err;
  }
  if (w < 8 || w > 0x7fff) {
    const err = new Error('HDR encode needs width between 8 and 32767 (RGBE RLE)');
    err.code = 'BAD_SIZE';
    throw err;
  }
  if (!rgba || rgba.length < w * h * 4) {
    const err = new Error('HDR encode pixel buffer is too short');
    err.code = 'BAD_BUFFER';
    throw err;
  }
  const strength = clampStrength(options.strength);

  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`;
  const headerBytes = Array.from(new TextEncoder().encode(header));
  const body = [];
  const row = new Uint8Array(w * 4);

  for (let y = 0; y < h; y += 1) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      const i = rowOff + x * 4;
      const r = inverseTonemapLinear(srgb8ToLinear(rgba[i]), strength);
      const g = inverseTonemapLinear(srgb8ToLinear(rgba[i + 1]), strength);
      const b = inverseTonemapLinear(srgb8ToLinear(rgba[i + 2]), strength);
      const rgbe = linearRgbToRgbe(r, g, b);
      const o = x * 4;
      row[o] = rgbe[0];
      row[o + 1] = rgbe[1];
      row[o + 2] = rgbe[2];
      row[o + 3] = rgbe[3];
    }
    appendScanline(body, row, w);
  }

  return Uint8Array.from(headerBytes.concat(body));
}
