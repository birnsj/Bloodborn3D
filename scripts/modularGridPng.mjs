/**
 * Node PNG for a modular measurement grid. Matches drawGridTexture line placement
 * so a starter export uses the same physical tile as the editor.
 */
import { deflateSync } from 'node:zlib';
import { gridTextureLayout, normalizeGridSettings } from '../src/materials/modularGridSpec.js';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.alloc(8 + data.length);
  body.writeUInt32BE(data.length, 0);
  body.write(type, 4, 4, 'ascii');
  data.copy(body, 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body.subarray(4)), 0);
  return Buffer.concat([body, crc]);
}

function hexRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function fillRect(rgba, size, x, y, w, h, rgb) {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(size, x + w);
  const y1 = Math.min(size, y + h);
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const i = (py * size + px) * 4;
      rgba[i] = rgb[0];
      rgba[i + 1] = rgb[1];
      rgba[i + 2] = rgb[2];
      rgba[i + 3] = 255;
    }
  }
}

export function encodePng(sizePx, rgba) {
  const stride = sizePx * 4;
  const raw = Buffer.alloc((stride + 1) * sizePx);
  for (let y = 0; y < sizePx; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(sizePx, 0);
  ihdr.writeUInt32BE(sizePx, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** @returns {Buffer} PNG bytes for the grid tile. */
export function renderModularGridPng(settings) {
  const grid = normalizeGridSettings(settings);
  const layout = gridTextureLayout(grid);
  if (!layout) throw new Error('Solid Color has no grid texture.');
  const { sizePx, cells, cellPx, pixelsPerEu } = layout;
  const rgba = Buffer.alloc(sizePx * sizePx * 4);
  fillRect(rgba, sizePx, 0, 0, sizePx, sizePx, hexRgb(grid.colors.background));
  const line = hexRgb(grid.colors.line);
  const both = (start, width) => {
    fillRect(rgba, sizePx, start, 0, width, sizePx, line);
    fillRect(rgba, sizePx, 0, start, sizePx, width, line);
  };
  const minor = Math.max(1, Math.round(grid.lineWidthEu * pixelsPerEu));
  for (let i = 1; i < cells; i += 1) both(Math.round(i * cellPx - minor / 2), minor);
  const half = Math.max(1, Math.round((grid.majorLineWidthEu * pixelsPerEu) / 2));
  both(0, half);
  both(sizePx - half, half);
  return encodePng(sizePx, rgba);
}
