/**
 * Saved measuring textures for modular pieces.
 * Mixed maps are one 1 m tile. Nested 50 / 25 / 5 eu boxes are shades of that map's color.
 * Measure 1M is the 16 × 16 checkerboard map; each labeled cell is 1 m.
 * Pieces repeat those maps. Pure and engine-neutral.
 */

export const MEASURE_TILE_EU = 100;
export const MEASURE_CELL_EU = 25;
export const MEASURE_SHADE_CELL_EU = 5;
export const MEASURE_GRID_LINES = Object.freeze([
  Object.freeze({ spacingEu: 5 }),
  Object.freeze({ spacingEu: 25 }),
  Object.freeze({ spacingEu: 50 }),
]);

function parseHex(hex) {
  const value = String(hex || '').replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function mixHex(from, to, amount) {
  const start = parseHex(from);
  const end = parseHex(to);
  return `#${start.map((channel, index) => {
    const mixed = Math.round(channel + (end[index] - channel) * amount);
    return mixed.toString(16).padStart(2, '0');
  }).join('')}`;
}

/** Shade of one 5 eu box. Nested 25 eu and 50 eu boxes use stronger shades of that same map color. */
export function measureMixedCellColor(entry, cellX, cellY) {
  const { light, dark } = entry.shade;
  const band50 = (Math.floor(cellX / 10) + Math.floor(cellY / 10)) % 2;
  const band25 = (Math.floor((cellX % 10) / 5) + Math.floor((cellY % 10) / 5)) % 2;
  const band5 = (cellX + cellY) % 2;
  const base = band50 ? dark : light;
  const other = band50 ? light : dark;
  let color = base;
  if (band25) color = mixHex(color, other, 0.36);
  if (band5) color = mixHex(color, other, 0.14);
  return color;
}

function measureEntry(sizePx, shade, extra = {}) {
  const id = extra.id || String(sizePx);
  const label = extra.label || `Measure ${id}`;
  const tileMeters = extra.tileMeters || 1;
  return Object.freeze({
    id,
    label,
    sizePx,
    tileMeters,
    texelsPerMeter: sizePx / tileMeters,
    uvScale: extra.uvScale ?? (1 / tileMeters),
    textureId: `tex_measure_${id}`,
    materialId: `mat_measure_${id}`,
    textureName: label,
    materialName: label,
    style: extra.style || 'mixed',
    shade: Object.freeze(shade),
  });
}

export const MEASURE_TEXTURES = Object.freeze([
  measureEntry(128, { light: '#f0d7a8', dark: '#8a5a22', border: '#f0b429', ink: '#2a1a08' }),
  measureEntry(256, { light: '#d5e0b8', dark: '#4d6230', border: '#f0b429', ink: '#1a2210' }),
  measureEntry(512, { light: '#c5e0dc', dark: '#2d5c58', border: '#f0b429', ink: '#102220' }),
  measureEntry(1024, { light: '#c9d7ea', dark: '#34557a', border: '#f0b429', ink: '#101820' }),
  measureEntry(2048, { light: '#d5dbe3', dark: '#3d4654', border: '#f0b429', ink: '#11151c' }),
  measureEntry(4096, { light: '#e4d0dc', dark: '#6a3d58', border: '#f0b429', ink: '#221018' }),
  measureEntry(1024, { light: '#3a4150', dark: '#1a1e28', border: '#e4e8ee', ink: '#f2f4f7' }, {
    id: '1m',
    label: 'Measure 1M',
    style: 'meter',
    tileMeters: 16,
  }),
]);

export const MEASURE_CHOICES = Object.freeze([
  Object.freeze({ id: 'solid', label: 'Solid Color' }),
  ...MEASURE_TEXTURES.map((entry) => Object.freeze({ id: entry.id, label: entry.label })),
]);

export const DEFAULT_MEASURE_ID = '2048';

export const DEFAULT_GRID_SETTINGS = Object.freeze({
  style: 'measure',
  measure: DEFAULT_MEASURE_ID,
  spacingEu: MEASURE_CELL_EU,
  texelsPerMeter: 2048,
});

export const MEASURE_TEXTURE_FOLDER = 'Engine Content/Modular Pieces/Textures';
export const MEASURE_MATERIAL_FOLDER = 'Engine Content/Modular Pieces/Materials';
export const MEASURE_MATERIAL_PREFIX = 'mat_measure_';
export const LEGACY_GRID_MATERIAL_PREFIX = 'mat_modgrid_';

const MEASURE_IDS = new Set(MEASURE_TEXTURES.map((entry) => entry.id));

export function measureTexture(id) {
  return MEASURE_TEXTURES.find((entry) => entry.id === String(id)) || null;
}

/** Labels baked into each saved measuring map so the densities stay distinct. */
export function measureTextureLabels(entry) {
  if (entry?.style === 'meter') return ['1M'];
  return [
    `${entry.sizePx} px`,
    '1 m × 1 m',
    `${entry.texelsPerMeter} px/m`,
    `${MEASURE_GRID_LINES.map((line) => line.spacingEu).join(' / ')} eu grid`,
  ];
}

function pickMeasure(raw = {}) {
  if (raw?.style === 'solid' || raw?.measure === 'solid') return 'solid';
  const direct = String(raw?.measure || '');
  if (MEASURE_IDS.has(direct)) return direct;
  const density = String(raw?.texelsPerMeter || '');
  if (MEASURE_IDS.has(density)) return density;
  return DEFAULT_MEASURE_ID;
}

/** Old generated-grid drafts and prefabs land on the matching saved map, or Measure 2048. */
export function normalizeGridSettings(raw = {}) {
  const measure = pickMeasure(raw);
  if (measure === 'solid') {
    return {
      style: 'solid',
      measure: 'solid',
      spacingEu: MEASURE_CELL_EU,
      texelsPerMeter: 2048,
    };
  }
  const texture = measureTexture(measure);
  return {
    style: 'measure',
    measure,
    spacingEu: MEASURE_CELL_EU,
    texelsPerMeter: texture.texelsPerMeter,
  };
}

export function measureAssets(settings) {
  const grid = normalizeGridSettings(settings);
  if (grid.style === 'solid') return { materialId: null, textureId: null, texture: null };
  const texture = measureTexture(grid.measure);
  return { materialId: texture.materialId, textureId: texture.textureId, texture };
}

/** Export uses the saved Engine Content maps. Missing files fail the piece. */
export function resolveMeasureAssets(settings, registry) {
  const wanted = measureAssets(settings);
  if (!wanted.materialId) return wanted;
  const assets = registry?.assets || [];
  const material = assets.find((asset) => asset.id === wanted.materialId);
  const texture = assets.find((asset) => asset.id === wanted.textureId);
  if (!material || !texture) {
    throw new Error(`${wanted.texture.label} is missing from Engine Content.`);
  }
  return wanted;
}

export function isMeasureMaterialId(id) {
  const value = String(id || '');
  return value.startsWith(MEASURE_MATERIAL_PREFIX) || value.startsWith(LEGACY_GRID_MATERIAL_PREFIX);
}

export function isModularGridMaterialId(id) {
  return isMeasureMaterialId(id);
}

export function measureMaterialDefinition(entry, { textureId = entry.textureId } = {}) {
  return {
    id: entry.materialId,
    name: entry.materialName,
    baseColor: '#ffffff',
    baseColorMapId: textureId,
    roughness: 0.85,
    metalness: 0.02,
    reflective: false,
    envMapIntensity: 0,
    uvScale: { x: entry.uvScale ?? 1, y: entry.uvScale ?? 1 },
  };
}
