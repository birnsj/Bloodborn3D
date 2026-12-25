/**
 * Perspective warp of a 4-corner region onto a rectangle.
 * Homography maps destination pixels back onto the source image.
 */

function solve8(matrix, rhs) {
  const n = 8;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null;
    if (pivot !== col) {
      const tmp = a[col];
      a[col] = a[pivot];
      a[pivot] = tmp;
    }
    const div = a[col][col];
    for (let j = col; j <= n; j += 1) a[col][j] /= div;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row[n]);
}

/**
 * Homography that maps destination (u, v) onto source (x, y).
 * destCorners and srcCorners are [{x,y} × 4] in the same order.
 */
export function homographyFromQuads(destCorners, srcCorners) {
  if (!destCorners || destCorners.length !== 4 || !srcCorners || srcCorners.length !== 4) {
    return null;
  }
  const matrix = [];
  const rhs = [];
  for (let i = 0; i < 4; i += 1) {
    const u = destCorners[i].x;
    const v = destCorners[i].y;
    const x = srcCorners[i].x;
    const y = srcCorners[i].y;
    matrix.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    rhs.push(x);
    matrix.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    rhs.push(y);
  }
  const h = solve8(matrix, rhs);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(h, u, v) {
  const w = h[6] * u + h[7] * v + h[8];
  if (Math.abs(w) < 1e-12) return null;
  return {
    x: (h[0] * u + h[1] * v + h[2]) / w,
    y: (h[3] * u + h[4] * v + h[5]) / w,
  };
}

function sampleBilinear(data, width, height, x, y) {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) {
    return [0, 0, 0, 0];
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;
  const out = [0, 0, 0, 0];
  for (let c = 0; c < 4; c += 1) {
    const top = data[i00 + c] * (1 - tx) + data[i10 + c] * tx;
    const bot = data[i01 + c] * (1 - tx) + data[i11 + c] * tx;
    out[c] = top * (1 - ty) + bot * ty;
  }
  return out;
}

/**
 * Warp srcQuad from source RGBA pixels onto a destW × destH rectangle.
 * @returns {Uint8ClampedArray}
 */
export function warpQuadPixels({
  data,
  width,
  height,
  srcQuad,
  destW,
  destH,
} = {}) {
  const outW = Math.max(1, Math.round(Number(destW) || 0));
  const outH = Math.max(1, Math.round(Number(destH) || 0));
  const destQuad = [
    { x: 0, y: 0 },
    { x: outW, y: 0 },
    { x: outW, y: outH },
    { x: 0, y: outH },
  ];
  const h = homographyFromQuads(destQuad, srcQuad);
  const out = new Uint8ClampedArray(outW * outH * 4);
  if (!h || !data) return out;
  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const mapped = applyHomography(h, x + 0.5, y + 0.5);
      const rgba = mapped
        ? sampleBilinear(data, width, height, mapped.x, mapped.y)
        : [0, 0, 0, 0];
      const i = (y * outW + x) * 4;
      out[i] = rgba[0];
      out[i + 1] = rgba[1];
      out[i + 2] = rgba[2];
      out[i + 3] = rgba[3];
    }
  }
  return out;
}
