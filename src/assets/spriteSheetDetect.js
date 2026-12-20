/**
 * Guess the frame grid of a sprite sheet from its pixels. Pure (no DOM, no Three.js): callers pass
 * a coverage image — one byte per pixel, 0 = empty — built with `coverageFromRgba`.
 *
 * Columns and rows are found separately. For each axis, every way to cut the picture into equal
 * cells (2..64 cells, at least 8 px each) is tried, and a cut line passes when it lies on an empty
 * gutter or on a sharp edge (one frame stops, the next starts). The finest cut whose lines all pass
 * wins: coarser cuts pass too (their lines are a subset), and finer ones slice through frames.
 *
 * This is a suggestion for the author to confirm, never applied silently.
 */
import { SPRITE_SHEET_MAX_CELLS, normalizeSpriteSheet } from './spriteSheet.js';

const MIN_CELL_PX = 8;
/** A line is a gutter when its mean coverage is below this (0..255), or a tenth of the picture mean. */
const GUTTER_ABS = 2;
const GUTTER_REL = 0.1;
/** A line is an edge when the jump across it is this many times the picture's average jump. */
const EDGE_RATIO = 4;
/** A cell is empty when no pixel's coverage is above this (0..255); faint fading frames still count. */
const EMPTY_PEAK = 1;

/**
 * One byte of coverage per pixel from RGBA bytes (canvas ImageData). Uses alpha, or brightness when
 * the picture has no transparency (sheets drawn on black).
 */
export function coverageFromRgba(rgba, width, height) {
  const n = width * height;
  const out = new Uint8Array(n);
  let opaque = true;
  for (let i = 0; i < n; i += 1) {
    if (rgba[i * 4 + 3] < 250) { opaque = false; break; }
  }
  for (let i = 0; i < n; i += 1) {
    const o = i * 4;
    out[i] = opaque ? Math.max(rgba[o], rgba[o + 1], rgba[o + 2]) : rgba[o + 3];
  }
  return out;
}

function profiles(coverage, width, height) {
  const colSum = new Float64Array(width);
  const rowSum = new Float64Array(height);
  const colJump = new Float64Array(width);
  const rowJump = new Float64Array(height);
  let total = 0;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const a = coverage[row + x];
      colSum[x] += a;
      rowSum[y] += a;
      total += a;
      if (x > 0) colJump[x] += Math.abs(a - coverage[row + x - 1]);
      if (y > 0) rowJump[y] += Math.abs(a - coverage[row - width + x]);
    }
  }
  return { colSum, rowSum, colJump, rowJump, mean: total / Math.max(1, width * height) };
}

/**
 * Cell counts for one axis whose cut lines all pass, finest first, each with how it passed.
 * `sum[i]` / `jump[i]` are totals over the `across` pixels of line i (jump: between i-1 and i).
 */
function passingCounts(sum, jump, length, across, mean) {
  const lineMean = (i) => sum[i] / across;
  let jumpTotal = 0;
  for (let i = 1; i < length; i += 1) jumpTotal += jump[i];
  const avgJump = jumpTotal / Math.max(1, (length - 1) * across);
  const gutterLimit = Math.max(GUTTER_ABS, GUTTER_REL * mean);

  const out = [];
  const maxCount = Math.min(SPRITE_SHEET_MAX_CELLS, Math.floor(length / MIN_CELL_PX));
  for (let count = 2; count <= maxCount; count += 1) {
    if (length % count !== 0) continue;
    const cell = length / count;
    let gutters = true;
    let ok = true;
    for (let k = 1; k < count && ok; k += 1) {
      const b = k * cell;
      const empty = Math.max(lineMean(b - 1), lineMean(b)) <= gutterLimit;
      const edge = avgJump > 0 && jump[b] / across >= EDGE_RATIO * avgJump;
      if (!empty) gutters = false;
      ok = empty || edge;
    }
    if (ok) out.push({ count, method: gutters ? 'gutters' : 'edges' });
  }
  return out.sort((a, b) => b.count - a.count);
}

/**
 * Coverage of every cell of `sheet`, row-major from the top-left: `mean` and `peak` (0..255) and
 * whether the cell is `empty`.
 */
export function spriteSheetCellCoverage(coverage, width, height, sheet) {
  const s = normalizeSpriteSheet(sheet);
  if (!s) return [];
  const cw = width / s.columns;
  const ch = height / s.rows;
  const out = [];
  for (let r = 0; r < s.rows; r += 1) {
    for (let c = 0; c < s.columns; c += 1) {
      const x0 = Math.floor(c * cw);
      const x1 = Math.floor((c + 1) * cw);
      const y0 = Math.floor(r * ch);
      const y1 = Math.floor((r + 1) * ch);
      let sum = 0;
      let peak = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const a = coverage[y * width + x];
          sum += a;
          if (a > peak) peak = a;
        }
      }
      out.push({ mean: sum / Math.max(1, (x1 - x0) * (y1 - y0)), peak, empty: peak <= EMPTY_PEAK });
    }
  }
  return out;
}

/** Frame count once trailing empty cells are dropped (at least 1). */
export function trailingFrameCount(cells) {
  let last = cells.length - 1;
  while (last > 0 && cells[last].empty) last -= 1;
  return Math.max(1, last + 1);
}

/** "floaty_7x7", "smoke 8×8" → { columns, rows } when the picture divides evenly. */
export function gridFromName(name, width, height) {
  const m = String(name || '').match(/(\d{1,2})\s*[x×]\s*(\d{1,2})(?!\d)/i);
  if (!m) return null;
  const columns = Number(m[1]);
  const rows = Number(m[2]);
  if (columns * rows < 2 || columns > SPRITE_SHEET_MAX_CELLS || rows > SPRITE_SHEET_MAX_CELLS) return null;
  if (width % columns !== 0 || height % rows !== 0) return null;
  return { columns, rows };
}

/**
 * A grid to offer, or null when most of its cells are empty (one image with blank space around it).
 * `finest`: this is the grid the pixels point to, not a coarser fallback.
 */
function candidate(columns, rows, method, finest, ctx) {
  const sheet = normalizeSpriteSheet({ columns, rows });
  if (!sheet) return null;
  const cells = spriteSheetCellCoverage(ctx.coverage, ctx.width, ctx.height, sheet);
  const filled = cells.filter((c) => !c.empty).length;
  if (filled < 2 || filled * 2 < cells.length) return null;
  const square = ctx.width / sheet.columns === ctx.height / sheet.rows;
  // Thin streaks pass the edge test on long thin cells; sheets without gutters use square frames.
  if (method === 'edges' && !square) return null;
  let confidence = 'low';
  if (finest && method === 'name') confidence = 'high';
  else if (finest && method === 'gutters' && square && filled >= 3) confidence = 'high';
  else if (finest && method !== 'shape' && (square || filled >= 3)) confidence = 'medium';
  return {
    columns: sheet.columns,
    rows: sheet.rows,
    frameCount: trailingFrameCount(cells),
    method,
    confidence,
  };
}

/**
 * @param {{ coverage: ArrayLike<number>, width: number, height: number, name?: string }} image
 * @returns {{
 *   best: { columns: number, rows: number, frameCount: number, method: string, confidence: 'high'|'medium'|'low' }|null,
 *   candidates: object[],
 * }} `best` null = looks like a single image, not a sheet.
 */
export function detectSpriteSheet({ coverage, width, height, name = '' }) {
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  if (!(w > 0) || !(h > 0) || !coverage || coverage.length < w * h) return { best: null, candidates: [] };
  const ctx = { coverage, width: w, height: h };
  const p = profiles(coverage, w, h);
  if (p.mean <= 0) return { best: null, candidates: [] };

  const cols = passingCounts(p.colSum, p.colJump, w, h, p.mean);
  const rows = passingCounts(p.rowSum, p.rowJump, h, w, p.mean);
  const options = [...cols.slice(0, 2), { count: 1, method: 'gutters' }];
  const rowOptions = [...rows.slice(0, 2), { count: 1, method: 'gutters' }];

  const found = [];
  for (const c of options) {
    for (const r of rowOptions) {
      if (c.count * r.count < 2) continue;
      const method = c.method === 'gutters' && r.method === 'gutters' ? 'gutters' : 'edges';
      const finest = c === options[0] && r === rowOptions[0];
      const cand = candidate(c.count, r.count, method, finest, ctx);
      if (cand) found.push(cand);
    }
  }

  const named = gridFromName(name, w, h);
  if (named) {
    const named0 = candidate(named.columns, named.rows, 'name', true, ctx);
    if (named0) {
      const rest = found.filter((c) => c.columns !== named.columns || c.rows !== named.rows);
      return { best: named0, candidates: [named0, ...rest].slice(0, 3) };
    }
  }

  if (!found.length) {
    // No cut line passed: a strip of square frames is still a fair guess (e.g. 768×256 → 3×1).
    const strip = w > h && w % h === 0 ? [w / h, 1] : h > w && h % w === 0 ? [1, h / w] : null;
    const cand = strip ? candidate(strip[0], strip[1], 'shape', true, ctx) : null;
    return { best: cand, candidates: cand ? [cand] : [] };
  }

  // The finest passing grid comes first; a coarser cut of the same grid is never a better answer.
  const [best, ...rest] = found;
  const alts = rest.filter((c) => best.columns % c.columns !== 0 || best.rows % c.rows !== 0);
  const square = (c) => w / c.columns === h / c.rows;
  alts.sort((a, b) => Number(square(b)) - Number(square(a)) || b.columns * b.rows - a.columns * a.rows);
  return { best, candidates: [best, ...alts].slice(0, 3) };
}
