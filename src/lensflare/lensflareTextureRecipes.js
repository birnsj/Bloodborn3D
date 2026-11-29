/**
 * Procedural lensflare sprite recipes (soft white-on-black for additive blending).
 * Pure math — no DOM / Three / React. Shared by the editor baker and the Node seed script.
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
  return (1 - r) * (1 - r);
}

/** Soft disc glow (main flare) — long photographic falloff, no hard rim. */
export function sampleMain(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const core = Math.exp(-r * r * 22);
  const mid = Math.exp(-r * r * 5.5) * 0.65;
  const bloom = Math.exp(-r * r * 1.6) * 0.4;
  return clamp01((core + mid + bloom) * edgeWindow(r));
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
  const core = Math.exp(-r * r * 28);
  const bloom = Math.exp(-r * r * 4) * 0.35;
  return clamp01((fill * 0.75 + core * 0.9 + bloom) * edgeWindow(r));
}

/** Soft annular ring halo — wide gaussian stroke, no UI-circle look. */
export function sampleRing(x, y, size) {
  const [nx, ny] = norm(x, y, size);
  const r = Math.hypot(nx, ny);
  if (r >= 1) return 0;
  const ringR = 0.52;
  const width = 0.14;
  const d = r - ringR;
  const ring = Math.exp(-(d * d) / (2 * width * width));
  const haze = Math.exp(-(d * d) * 6) * 0.28;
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
