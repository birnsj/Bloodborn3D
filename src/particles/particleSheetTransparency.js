/**
 * Knock out an opaque plate on a particle sheet so the art sits on transparency.
 * Pure: callers pass RGBA bytes. A single plate is flood-filled from the border
 * so interior dark art stays. A painted checkerboard is knocked out by its two
 * grey tones, including blue-tinted leftover squares around the art.
 */

const HARD_MATCH = 18;
const SOFT_MATCH = 36;
const GREY_SAT = 22;

function channelDist(r, g, b, br, bg, bb) {
  return Math.max(Math.abs(r - br), Math.abs(g - bg), Math.abs(b - bb));
}

function isGrey(r, g, b) {
  return Math.max(r, g, b) - Math.min(r, g, b) <= GREY_SAT;
}

function satOf(r, g, b) {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function sampleAt(rgba, width, x, y) {
  const o = (y * width + x) * 4;
  return { r: rgba[o], g: rgba[o + 1], b: rgba[o + 2], a: rgba[o + 3] };
}

function distToBackgrounds(r, g, b, backgrounds) {
  let best = 255;
  for (const bg of backgrounds) {
    const d = channelDist(r, g, b, bg.r, bg.g, bg.b);
    if (d < best) best = d;
  }
  return best;
}

function clusterBorderColors(samples) {
  const clusters = [];
  for (const sample of samples) {
    let hit = clusters.find((cluster) => (
      channelDist(sample.r, sample.g, sample.b, cluster.r, cluster.g, cluster.b) <= HARD_MATCH
    ));
    if (!hit) {
      hit = { r: sample.r, g: sample.g, b: sample.b, n: 0, grey: isGrey(sample.r, sample.g, sample.b) };
      clusters.push(hit);
    }
    hit.n += 1;
  }
  clusters.sort((a, b) => b.n - a.n);
  return clusters;
}

function luminance(r, g, b) {
  return (r + g + b) / 3;
}

function looksLikePaintedCheckerboard(rgba, width, height) {
  let grey = 0;
  let flips = 0;
  let pairs = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width - 1; x += 1) {
      const o = (y * width + x) * 4;
      const n = o + 4;
      if (rgba[o + 3] < 250 || rgba[n + 3] < 250) continue;
      if (!isGrey(rgba[o], rgba[o + 1], rgba[o + 2])) continue;
      if (!isGrey(rgba[n], rgba[n + 1], rgba[n + 2])) continue;
      grey += 1;
      pairs += 1;
      if (Math.abs(luminance(rgba[o], rgba[o + 1], rgba[o + 2]) - luminance(rgba[n], rgba[n + 1], rgba[n + 2])) >= 28) {
        flips += 1;
      }
    }
  }
  return grey > 32 && pairs > 0 && flips / pairs > 0.04;
}

function sampleBackgrounds(rgba, width, height) {
  const samples = [];
  const push = (x, y) => {
    const px = sampleAt(rgba, width, x, y);
    if (px.a < 250) return;
    samples.push(px);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  if (!samples.length) {
    const stepX = Math.max(1, Math.floor(width / 16));
    const stepY = Math.max(1, Math.floor(height / 16));
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) push(x, y);
    }
  }
  const clusters = clusterBorderColors(samples);
  if (!clusters.length) return [];
  const greys = clusters.filter((cluster) => cluster.grey);
  if (greys.length >= 2) return greys;
  return [clusters[0]];
}

function fadeAlpha(distance) {
  if (distance <= HARD_MATCH) return 0;
  return Math.round(((distance - HARD_MATCH) / (SOFT_MATCH - HARD_MATCH)) * 255);
}

function median(values) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[(sorted.length / 2) | 0];
}

function estimateCheckerPeriod(rgba, width, height) {
  const runs = [];
  const rows = [0, 2, Math.min(height - 1, 8), Math.max(0, height - 3)];
  for (const y of rows) {
    let run = 1;
    let prev = luminance(rgba[y * width * 4], rgba[y * width * 4 + 1], rgba[y * width * 4 + 2]);
    for (let x = 1; x < width; x += 1) {
      const o = (y * width + x) * 4;
      if (rgba[o + 3] < 250 || !isGrey(rgba[o], rgba[o + 1], rgba[o + 2])) {
        if (run >= 2) runs.push(run);
        run = 1;
        prev = luminance(rgba[o], rgba[o + 1], rgba[o + 2]);
        continue;
      }
      const lum = luminance(rgba[o], rgba[o + 1], rgba[o + 2]);
      if (Math.abs(lum - prev) >= 28) {
        if (run >= 2) runs.push(run);
        run = 1;
        prev = lum;
      } else {
        run += 1;
      }
    }
    if (run >= 2) runs.push(run);
  }
  const period = median(runs.filter((run) => run >= 2 && run <= 64));
  return period >= 2 ? period : 0;
}

function checkerPalette(backgrounds) {
  const greys = backgrounds.filter((bg) => bg.grey);
  const list = (greys.length >= 2 ? greys : backgrounds).slice(0, 2);
  if (list.length === 1) return [list[0], list[0]];
  list.sort((a, b) => luminance(a.r, a.g, a.b) - luminance(b.r, b.g, b.b));
  return list;
}

function expectedChecker(x, y, period, dark, light, darkAtOrigin) {
  const tile = ((Math.floor(x / period) + Math.floor(y / period)) % 2) === 0;
  const darkTile = darkAtOrigin ? tile : !tile;
  return darkTile ? dark : light;
}

function isFlamePixel(r, g, b) {
  const sat = satOf(r, g, b);
  const mx = Math.max(r, g, b);
  return (sat >= 70 && mx >= 200) || (sat >= 110 && mx >= 165) || sat >= 150;
}

function isCheckerishPixel(r, g, b, x, y, period, dark, light, darkAtOrigin) {
  if (isFlamePixel(r, g, b)) return false;
  const expected = expectedChecker(x, y, period, dark, light, darkAtOrigin);
  const d = channelDist(r, g, b, expected.r, expected.g, expected.b);
  const d2 = Math.min(
    channelDist(r, g, b, dark.r, dark.g, dark.b),
    channelDist(r, g, b, light.r, light.g, light.b),
  );
  const sat = satOf(r, g, b);
  const lum = luminance(r, g, b);
  const mx = Math.max(r, g, b);
  if (d <= 48 || d2 <= 56) return true;
  if (sat <= 36 && lum >= 64 && lum <= 178) return true;
  // Flame glow tints leftover checker squares blue without turning them into fire.
  if (Math.abs(r - g) <= 18 && b > r + 12 && sat <= 100 && mx <= 205 && lum <= 180 && Math.min(r, g, b) <= 160) {
    return true;
  }
  return false;
}

function knockOutCheckerboard(rgba, width, height, backgrounds) {
  const [dark, light] = checkerPalette(backgrounds);
  const period = estimateCheckerPeriod(rgba, width, height) || 2;
  const origin = sampleAt(rgba, width, 0, 0);
  const darkAtOrigin = channelDist(origin.r, origin.g, origin.b, dark.r, dark.g, dark.b)
    <= channelDist(origin.r, origin.g, origin.b, light.r, light.g, light.b);
  const seen = new Uint8Array(width * height);
  const stack = [];
  const tryPush = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (seen[idx]) return;
    const o = idx * 4;
    if (rgba[o + 3] < 250) {
      seen[idx] = 1;
      stack.push(idx);
      return;
    }
    if (!isCheckerishPixel(rgba[o], rgba[o + 1], rgba[o + 2], x, y, period, dark, light, darkAtOrigin)) {
      return;
    }
    seen[idx] = 1;
    stack.push(idx);
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) tryPush(x, y);
  }

  let changed = false;
  while (stack.length) {
    const idx = stack.pop();
    const x = idx % width;
    const y = (idx / width) | 0;
    const o = idx * 4;
    if (rgba[o + 3] > 0) {
      rgba[o + 3] = 0;
      changed = true;
    }
    const grow = (nx, ny) => {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return;
      const nidx = ny * width + nx;
      if (seen[nidx]) return;
      const no = nidx * 4;
      if (rgba[no + 3] < 250) {
        seen[nidx] = 1;
        stack.push(nidx);
        return;
      }
      const r = rgba[no];
      const g = rgba[no + 1];
      const b = rgba[no + 2];
      if (isFlamePixel(r, g, b)) return;
      if (isCheckerishPixel(r, g, b, nx, ny, period, dark, light, darkAtOrigin)
        || (satOf(r, g, b) <= 120 && Math.max(r, g, b) <= 215 && luminance(r, g, b) <= 190
          && isCheckerishPixel(r, g, b, x, y, period, dark, light, darkAtOrigin))) {
        seen[nidx] = 1;
        stack.push(nidx);
      }
    };
    grow(x + 1, y);
    grow(x - 1, y);
    grow(x, y + 1);
    grow(x, y - 1);
  }
  return changed;
}

function knockOutFlood(rgba, width, height, backgrounds) {
  const seen = new Uint8Array(width * height);
  const stack = [];

  const tryPush = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (seen[idx]) return;
    const o = idx * 4;
    if (rgba[o + 3] < 250) {
      seen[idx] = 1;
      stack.push(idx);
      return;
    }
    if (distToBackgrounds(rgba[o], rgba[o + 1], rgba[o + 2], backgrounds) > SOFT_MATCH) return;
    seen[idx] = 1;
    stack.push(idx);
  };

  for (let x = 0; x < width; x += 1) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  let changed = false;
  while (stack.length) {
    const idx = stack.pop();
    const x = idx % width;
    const y = (idx / width) | 0;
    const o = idx * 4;
    if (rgba[o + 3] >= 250) {
      const d = distToBackgrounds(rgba[o], rgba[o + 1], rgba[o + 2], backgrounds);
      const next = fadeAlpha(d);
      if (next < rgba[o + 3]) {
        rgba[o + 3] = next;
        changed = true;
      }
    }
    tryPush(x + 1, y);
    tryPush(x - 1, y);
    tryPush(x, y + 1);
    tryPush(x, y - 1);
  }
  return changed;
}

/** True when a real share of the picture is already see-through, so there is no plate to remove. */
export function hasMeaningfulTransparency(rgba, width, height) {
  const pixels = Math.max(0, Math.floor(width) * Math.floor(height));
  let clear = 0;
  for (let i = 0; i < pixels; i += 1) {
    if (rgba[i * 4 + 3] < 250) clear += 1;
  }
  return pixels > 0 && clear / pixels >= 0.01;
}

/**
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @returns {{ rgba: Uint8ClampedArray, changed: boolean }}
 */
export function knockOutParticleSheetBackground(rgba, width, height) {
  const w = Math.max(0, Math.floor(Number(width) || 0));
  const h = Math.max(0, Math.floor(Number(height) || 0));
  const out = new Uint8ClampedArray(rgba || []);
  if (!(w > 0 && h > 0) || out.length < w * h * 4) {
    return { rgba: out, changed: false };
  }

  const backgrounds = sampleBackgrounds(out, w, h);
  const checker = looksLikePaintedCheckerboard(out, w, h)
    || (backgrounds.length > 1 && backgrounds.every((bg) => bg.grey));
  if (!backgrounds.length && !checker) return { rgba: out, changed: false };
  const plate = backgrounds.length ? backgrounds : [{ r: 128, g: 128, b: 128, grey: true }];
  const changed = checker
    ? knockOutCheckerboard(out, w, h, plate)
    : knockOutFlood(out, w, h, plate);
  if (changed) {
    // Transparent pixels keep no plate colour, so filtering cannot pull the checker back.
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] === 0) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
      }
    }
  }
  return { rgba: out, changed };
}
