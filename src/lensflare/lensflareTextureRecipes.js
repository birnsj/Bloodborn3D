/**
 * Procedural lensflare sprite recipes (soft white glow shaped by alpha).
 * Pure math — no DOM / Three / React. Shared by the editor baker and the Node seed script.
 *
 * Three.js Lensflare uses AdditiveBlending (src × srcAlpha + dst). Encode as
 * RGB = white, A = luminance so edges are transparent and black never punches a hole.
 */

export const LENSFLARE_TEXTURE_SIZE = 512;

/** @typedef {(x: number, y: number, size: number) => number} LensflareSampleFn */

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   fileName: string,
 *   sample: LensflareSampleFn,
 * }} LensflareTextureRecipe
 */

export const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Normalized coords in [-1,1], with safe margin so |n|<=1 stays inside black border. */
export function norm(x, y, size) {
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const s = size * 0.42; // content radius — outer ~16% pure black
  return [(x - cx) / s, (y - cy) / s];
}

function edgeWindow(r) {
  if (r >= 1) return 0;
  // Fade starts earlier so shaped sprites (hex/ring) don't read as hard frosted discs.
  return smoothstep(1, 0.72, r);
}

/**
 * Soft glow (main flare) — bright core + smooth glow halo.
 * Avoid a flat mid-alpha plateau (that reads as a frosted disc); keep a real glow.
 */
export function sampleMain(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  const core = Math.exp(-r * r * 20);
  const glow = Math.exp(-r * r * 5) * 0.55;
  const outer = Math.exp(-r * r * 2) * 0.18;
  return clamp01(core + glow + outer);
}

/** Soft hexagonal bokeh glint (camera iris), not an outlined hex or star. */
export function sampleHex(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;

  const ang = Math.PI / 6;
  const px = Math.abs(nx * Math.cos(ang) - ny * Math.sin(ang));
  const py = Math.abs(nx * Math.sin(ang) + ny * Math.cos(ang));
  const kx = Math.cos(Math.PI / 6);
  const ky = Math.sin(Math.PI / 6);
  const d = Math.max(px * kx + py * ky, py) - 0.42;

  const fill = clamp01(1 - smoothstep(-0.18, 0.22, d));
  const core = Math.exp(-r * r * 32);
  const bloom = Math.exp(-r * r * 10) * 0.18;
  return clamp01((fill * 0.7 + core * 0.95 + bloom) * edgeWindow(r));
}

/** Soft annular ring halo — thin stroke, minimal haze (haze read as a frosted disc). */
export function sampleRing(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const ringR = 0.52;
  const width = 0.1;
  const d = r - ringR;
  const ring = Math.exp(-(d * d) / (2 * width * width));
  const haze = Math.exp(-(d * d) * 10) * 0.12;
  return clamp01((ring + haze) * edgeWindow(r));
}

/** Horizontal anamorphic streak (cinematic bloom). */
export function sampleStreak(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const horiz = Math.exp(-nx * nx * 1.1) * Math.exp(-ny * ny * 48);
  const soft = Math.exp(-nx * nx * 0.35) * Math.exp(-ny * ny * 12) * 0.45;
  const core = Math.exp(-r * r * 40) * 0.85;
  return clamp01((horiz + soft + core) * edgeWindow(r));
}

/** Multi-blade aperture iris ring. */
export function sampleIris(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const blades = 6;
  const ang = Math.atan2(ny, nx);
  const sector = ((ang / (Math.PI * 2)) * blades + blades) % 1;
  const blade = 1 - Math.abs(sector - 0.5) * 2;
  const ringR = 0.48;
  const width = 0.11;
  const d = r - ringR;
  const ring = Math.exp(-(d * d) / (2 * width * width));
  const faceted = ring * (0.55 + 0.45 * Math.pow(blade, 1.6));
  const haze = Math.exp(-(d * d) * 5) * 0.22;
  const core = Math.exp(-r * r * 30) * 0.2;
  return clamp01((faceted + haze + core) * edgeWindow(r));
}

/** Classic cross / plus starburst. */
export function sampleCross(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const h = Math.exp(-nx * nx * 1.4) * Math.exp(-ny * ny * 55);
  const v = Math.exp(-ny * ny * 1.4) * Math.exp(-nx * nx * 55);
  const d1 = (nx + ny) * Math.SQRT1_2;
  const d2 = (nx - ny) * Math.SQRT1_2;
  const diagA = Math.exp(-d1 * d1 * 2.2) * Math.exp(-d2 * d2 * 70) * 0.55;
  const diagB = Math.exp(-d2 * d2 * 2.2) * Math.exp(-d1 * d1 * 70) * 0.55;
  const core = Math.exp(-r * r * 35);
  return clamp01((h + v + diagA + diagB + core) * edgeWindow(r));
}

/** Soft multi-disc ghost orbs along a diagonal. */
export function sampleGhost(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const centers = [
    [0, 0, 0.9, 18],
    [0.28, 0.12, 0.55, 28],
    [-0.32, -0.08, 0.4, 36],
    [0.48, -0.18, 0.28, 48],
  ];
  let acc = 0;
  for (const [cx, cy, amp, sharp] of centers) {
    const dx = nx - cx;
    const dy = ny - cy;
    acc += amp * Math.exp(-(dx * dx + dy * dy) * sharp);
  }
  return clamp01(acc * edgeWindow(r));
}

/** Delicate thin chromatic-style halo (luminance only). */
export function sampleHalo(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const ringR = 0.62;
  const width = 0.045;
  const d = r - ringR;
  const thin = Math.exp(-(d * d) / (2 * width * width));
  const outer = Math.exp(-((r - 0.72) ** 2) / (2 * 0.03 * 0.03)) * 0.35;
  const haze = Math.exp(-(d * d) * 18) * 0.18;
  return clamp01((thin + outer + haze) * edgeWindow(r));
}

/**
 * Soft radial spike fan. `rays` evenly spaced; `acrossSharp` is angular tightness;
 * `along` controls how far spikes travel (higher = shorter).
 */
function sampleRayFan(nx, ny, rays, acrossSharp, along) {
  const r = Math.hypot(nx, ny);
  if (r <= 1e-6) return 1;
  const ang = Math.atan2(ny, nx);
  const sector = Math.PI / rays;
  const a = ((ang % (2 * sector)) + 2 * sector) % (2 * sector);
  const dAng = Math.min(a, 2 * sector - a);
  const spike = Math.exp(-(dAng * dAng) * acrossSharp) * Math.exp(-r * r * along);
  return spike;
}

/** Classic 4-point sparkle star. */
export function sampleStar4(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const rays = sampleRayFan(nx, ny, 4, 140, 1.35);
  const tips = sampleRayFan(nx, ny, 4, 320, 0.55) * 0.55;
  const core = Math.exp(-r * r * 42);
  const glow = Math.exp(-r * r * 6) * 0.35;
  return clamp01((rays + tips + core + glow) * edgeWindow(r));
}

/** Dense 8-point diffraction starburst. */
export function sampleStar8(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const primary = sampleRayFan(nx, ny, 8, 220, 0.85);
  const fine = sampleRayFan(nx, ny, 8, 480, 0.4) * 0.45;
  const core = Math.exp(-r * r * 38);
  const bloom = Math.exp(-r * r * 4.5) * 0.28;
  return clamp01((primary + fine + core + bloom) * edgeWindow(r));
}

/** Tight sci-fi spark — short bright rays + hot core. */
export function sampleSpark(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const rays = sampleRayFan(nx, ny, 6, 260, 3.2);
  const secondary = sampleRayFan(nx + ny * 0.05, ny - nx * 0.05, 6, 400, 5) * 0.35;
  const core = Math.exp(-r * r * 55);
  const mid = Math.exp(-r * r * 14) * 0.55;
  return clamp01((rays * 0.85 + secondary + core + mid) * edgeWindow(r));
}

/** Sci-fi energy burst — many thin radial spokes. */
export function sampleBurst(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const spokes = sampleRayFan(nx, ny, 16, 900, 1.1);
  const long = sampleRayFan(nx, ny, 8, 180, 0.7) * 0.4;
  const core = Math.exp(-r * r * 30);
  const disc = Math.exp(-r * r * 8) * 0.4;
  return clamp01((spokes + long + core + disc) * edgeWindow(r));
}

/** Soft nova — long delicate spikes over a gentle glow. */
export function sampleNova(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const long = sampleRayFan(nx, ny, 6, 110, 0.45);
  const fine = sampleRayFan(nx, ny, 12, 500, 0.9) * 0.35;
  const core = Math.exp(-r * r * 28);
  const aura = Math.exp(-r * r * 2.2) * 0.42;
  return clamp01((long + fine + core + aura) * edgeWindow(r));
}

/** Six-point star (asterisk sparkle). */
export function sampleStar6(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const rays = sampleRayFan(nx, ny, 6, 170, 1.1);
  const tips = sampleRayFan(nx, ny, 6, 360, 0.5) * 0.5;
  const core = Math.exp(-r * r * 40);
  const glow = Math.exp(-r * r * 5.5) * 0.32;
  return clamp01((rays + tips + core + glow) * edgeWindow(r));
}

/** Twinkle — uneven 5-ish spikes with a bright core (cartoon star glint). */
export function sampleTwinkle(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const rays = sampleRayFan(nx, ny, 5, 200, 0.95);
  const long = sampleRayFan(nx, ny, 5, 90, 0.35) * 0.55;
  const core = Math.exp(-r * r * 48);
  const glow = Math.exp(-r * r * 7) * 0.38;
  return clamp01((rays + long + core + glow) * edgeWindow(r));
}

/** @type {LensflareTextureRecipe[]} */
export const LENSFLARE_TEXTURE_RECIPES = Object.freeze([
  {
    id: 'main',
    name: 'Soft Main',
    fileName: 'tex_flare_main.png',
    sample: sampleMain,
  },
  {
    id: 'hex',
    name: 'Hex Glint',
    fileName: 'tex_flare_hex.png',
    sample: sampleHex,
  },
  {
    id: 'ring',
    name: 'Soft Ring',
    fileName: 'tex_flare_ring.png',
    sample: sampleRing,
  },
  {
    id: 'streak',
    name: 'Anamorphic Streak',
    fileName: 'tex_flare_streak.png',
    sample: sampleStreak,
  },
  {
    id: 'iris',
    name: 'Aperture Iris',
    fileName: 'tex_flare_iris.png',
    sample: sampleIris,
  },
  {
    id: 'cross',
    name: 'Cross Spike',
    fileName: 'tex_flare_cross.png',
    sample: sampleCross,
  },
  {
    id: 'ghost',
    name: 'Ghost Orbs',
    fileName: 'tex_flare_ghost.png',
    sample: sampleGhost,
  },
  {
    id: 'halo',
    name: 'Thin Halo',
    fileName: 'tex_flare_halo.png',
    sample: sampleHalo,
  },
  {
    id: 'star4',
    name: '4-Point Star',
    fileName: 'tex_flare_star4.png',
    sample: sampleStar4,
  },
  {
    id: 'star6',
    name: '6-Point Star',
    fileName: 'tex_flare_star6.png',
    sample: sampleStar6,
  },
  {
    id: 'star8',
    name: '8-Point Starburst',
    fileName: 'tex_flare_star8.png',
    sample: sampleStar8,
  },
  {
    id: 'twinkle',
    name: 'Twinkle Star',
    fileName: 'tex_flare_twinkle.png',
    sample: sampleTwinkle,
  },
  {
    id: 'nova',
    name: 'Nova Star',
    fileName: 'tex_flare_nova.png',
    sample: sampleNova,
  },
  {
    id: 'spark',
    name: 'Sci-Fi Spark',
    fileName: 'tex_flare_spark.png',
    sample: sampleSpark,
  },
  {
    id: 'burst',
    name: 'Sci-Fi Burst',
    fileName: 'tex_flare_burst.png',
    sample: sampleBurst,
  },
]);

export function getLensflareTextureRecipe(id) {
  return LENSFLARE_TEXTURE_RECIPES.find((r) => r.id === id) || null;
}

/**
 * Map a texture asset id (seed `tex_flare_*` or Generate `flare_<recipe>_…`) to a recipe id.
 * @param {string|null|undefined} assetId
 * @returns {string|null}
 */
export function recipeIdFromTextureAssetId(assetId) {
  const s = String(assetId || '');
  if (!s) return null;
  for (const r of LENSFLARE_TEXTURE_RECIPES) {
    const stem = r.fileName.replace(/\.png$/i, '');
    if (s === stem || s === r.id) return r.id;
    if (s.startsWith(`${stem}_`) || s.startsWith(`flare_${r.id}`)) return r.id;
  }
  return null;
}

/** Max sample along the four image borders (should be ~0 for safe additive sprites). */
export function recipeBorderMax(sample, size = LENSFLARE_TEXTURE_SIZE) {
  let max = 0;
  for (let i = 0; i < size; i++) {
    for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) {
      max = Math.max(max, sample(x, y, size));
    }
  }
  return max;
}

/** Rasterize a recipe sample into a luminance field [0,1]. */
export function sampleRecipeToField(sample, size = LENSFLARE_TEXTURE_SIZE) {
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      out[y * size + x] = clamp01(sample(x, y, size));
    }
  }
  return out;
}

/**
 * Map Generate Smooth slider (0–1) to a blur radius in pixels.
 * 0 = sharp bake; 1 ≈ 12% of texture size (~61 px at 512) — clearly soft.
 */
export function lensflareSmoothRadius(smoothness, size = LENSFLARE_TEXTURE_SIZE) {
  const s = Number.isFinite(Number(smoothness)) ? clamp01(Number(smoothness)) : 0;
  if (s <= 0) return 0;
  return Math.max(1, Math.round(s * size * 0.12));
}

function sampleFieldClamp(field, size, x, y) {
  if (x < 0 || y < 0 || x >= size || y >= size) return 0;
  return field[y * size + x];
}

/**
 * Separable box blur on a luminance field. Out-of-bounds samples are black
 * so additive sprites keep a dark margin.
 */
export function blurLensflareField(field, size, radius) {
  const r = Math.max(0, Math.round(Number(radius) || 0));
  if (r <= 0) return field.slice(0);
  const tmp = new Float32Array(size * size);
  const out = new Float32Array(size * size);
  const span = r * 2 + 1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += sampleFieldClamp(field, size, x + k, y);
      tmp[y * size + x] = sum / span;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += sampleFieldClamp(tmp, size, x, y + k);
      out[y * size + x] = sum / span;
    }
  }
  return out;
}

/** Sample + optional Smooth blur used by the PNG baker (two-pass ≈ Gaussian). */
export function bakeLensflareLuminanceField(sample, size, smoothness = 0) {
  let field = sampleRecipeToField(sample, size);
  const radius = lensflareSmoothRadius(smoothness, size);
  if (radius <= 0) return field;
  field = blurLensflareField(field, size, radius);
  field = blurLensflareField(field, size, Math.max(1, Math.round(radius * 0.55)));
  return field;
}

/**
 * Pack a luminance field into RGBA bytes for Three.js Lensflare AdditiveBlending:
 * white RGB, alpha = luminance (transparent edges; no opaque black plate).
 * @param {Float32Array|number[]} field
 * @param {Uint8ClampedArray|Uint8Array} [out]
 * @returns {Uint8ClampedArray|Uint8Array}
 */
export function encodeLensflareRgba(field, out) {
  const n = field.length;
  const rgba = out && out.length >= n * 4
    ? out
    : new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, Math.min(255, Math.round(clamp01(field[i]) * 255)));
    const o = i * 4;
    rgba[o] = 255;
    rgba[o + 1] = 255;
    rgba[o + 2] = 255;
    rgba[o + 3] = a;
  }
  return rgba;
}
