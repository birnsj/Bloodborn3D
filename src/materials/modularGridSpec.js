/**
 * Saved measuring textures for modular pieces.
 * Each map is one 1 m tile split into four 25 eu cells. Pieces repeat that tile.
 * Pure and engine-neutral.
 */

export const MEASURE_TILE_EU = 100;
export const MEASURE_CELL_EU = 25;

function measureEntry(sizePx, shade) {
  const id = String(sizePx);
  return Object.freeze({
    id,
    label: `Measure ${id}`,
    sizePx,
    texelsPerMeter: sizePx,
    textureId: `tex_measure_${id}`,
    materialId: `mat_measure_${id}`,
    textureName: `Measure ${id}`,
    materialName: `Measure ${id}`,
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

/** Labels baked into each saved measuring map so the six densities stay distinct. */
export function measureTextureLabels(entry) {
  const cells = MEASURE_TILE_EU / MEASURE_CELL_EU;
  return [
    `${entry.sizePx} px`,
    '1 m × 1 m',
    `${entry.texelsPerMeter} px/m`,
    `${cells} × ${MEASURE_CELL_EU} eu cells`,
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

/** Kept so older call sites that asked for a generated material id still resolve. */
export function gridMaterialId(settings) {
  return measureAssets(settings).materialId;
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
    uvScale: { x: 1, y: 1 },
  };
}
