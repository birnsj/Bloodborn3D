/**
 * Modular piece grid textures: settings, physical layout and reuse signature.
 * Pure and engine-neutral; the pixels are drawn by the editor.
 *
 * Physical size never depends on pixel rounding: a texture always covers
 * `periodEu` of surface because the material repeats it with uvScale 100 / periodEu
 * over UVs that are measured in meters.
 */

export const GRID_STYLES = Object.freeze(['solid', 'measurement', 'labeled', 'density', 'custom']);

export const GRID_STYLE_LABELS = Object.freeze({
  solid: 'Solid Color',
  measurement: 'Measurement Grid',
  labeled: 'Labeled Measurement Grid',
  density: 'Texel Density Checker',
  custom: 'Custom Grid',
});

export const GRID_SPACINGS = Object.freeze([8, 16, 32, 64, 128, 256]);
export const TEXEL_DENSITIES = Object.freeze([128, 256, 512, 1024, 2048]);

/** Smallest surface length one texture covers, so fine grids still repeat rarely. */
export const MIN_GRID_PERIOD_EU = 128;

export const DEFAULT_GRID_COLORS = Object.freeze({
  background: '#d6d9de',
  line: '#4b5563',
  label: '#1f2937',
});

export const MAX_GRID_LINE_EU = 16;

export const DEFAULT_GRID_SETTINGS = Object.freeze({
  style: 'measurement',
  spacingEu: 32,
  texelsPerMeter: 512,
  colors: DEFAULT_GRID_COLORS,
  lineWidthEu: 1,
  majorLineWidthEu: 2,
  labels: false,
});

export const MODULAR_GRID_MATERIAL_PREFIX = 'mat_modgrid_';
export const MODULAR_GRID_SIGNATURE_KEY = 'modularGridSignature';

const HEX = /^#[0-9a-f]{6}$/i;

const pickColor = (value, fallback) => (HEX.test(String(value || '')) ? String(value).toLowerCase() : fallback);

const pickOne = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

function pickLine(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_GRID_LINE_EU, Math.max(0.25, Math.round(n * 4) / 4));
}

export function normalizeGridSettings(raw = {}) {
  const style = pickOne(raw?.style, GRID_STYLES, DEFAULT_GRID_SETTINGS.style);
  const custom = style === 'custom';
  return {
    style,
    spacingEu: pickOne(Number(raw?.spacingEu), GRID_SPACINGS, DEFAULT_GRID_SETTINGS.spacingEu),
    texelsPerMeter: pickOne(
      Number(raw?.texelsPerMeter),
      TEXEL_DENSITIES,
      DEFAULT_GRID_SETTINGS.texelsPerMeter,
    ),
    colors: {
      background: pickColor(raw?.colors?.background, DEFAULT_GRID_COLORS.background),
      line: pickColor(raw?.colors?.line, DEFAULT_GRID_COLORS.line),
      label: pickColor(raw?.colors?.label, DEFAULT_GRID_COLORS.label),
    },
    // Line weights are a Custom Grid setting; the built-in styles stay consistent.
    lineWidthEu: custom
      ? pickLine(raw?.lineWidthEu, DEFAULT_GRID_SETTINGS.lineWidthEu)
      : DEFAULT_GRID_SETTINGS.lineWidthEu,
    majorLineWidthEu: custom
      ? pickLine(raw?.majorLineWidthEu, DEFAULT_GRID_SETTINGS.majorLineWidthEu)
      : DEFAULT_GRID_SETTINGS.majorLineWidthEu,
    labels: style === 'labeled' || style === 'density' || (custom && raw?.labels === true),
  };
}

/** @returns {null | object} null for Solid Color, which needs no texture. */
export function gridTextureLayout(settings) {
  const grid = normalizeGridSettings(settings);
  if (grid.style === 'solid') return null;
  const periodEu = Math.max(grid.spacingEu, MIN_GRID_PERIOD_EU);
  const exactPx = (periodEu / 100) * grid.texelsPerMeter;
  const sizePx = Math.round(exactPx);
  const cells = periodEu / grid.spacingEu;
  return {
    periodEu,
    sizePx,
    cells,
    cellPx: sizePx / cells,
    uvScale: 100 / periodEu,
    pixelsPerEu: sizePx / periodEu,
    densityErrorPercent: (Math.abs(sizePx - exactPx) / exactPx) * 100,
  };
}

/** FNV-1a over two seeds: deterministic in the browser and in Node, no crypto needed. */
function hash(text) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ code, 0x85ebca6b) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`.slice(0, 12);
}

/** Identical settings give identical signatures, which is how textures are reused. */
export function gridSignature(settings) {
  const g = normalizeGridSettings(settings);
  if (g.style === 'solid') return 'solid';
  return hash([
    'v1', g.style, g.spacingEu, g.texelsPerMeter,
    g.colors.background, g.colors.line, g.labels ? g.colors.label : '-',
    g.lineWidthEu, g.majorLineWidthEu, g.labels ? 1 : 0,
  ].join('|'));
}

export function gridMaterialId(settings) {
  return `${MODULAR_GRID_MATERIAL_PREFIX}${gridSignature(settings)}`;
}

export function isModularGridMaterialId(id) {
  return String(id || '').startsWith(MODULAR_GRID_MATERIAL_PREFIX);
}

export function gridAssetName(settings) {
  const g = normalizeGridSettings(settings);
  if (g.style === 'solid') return 'ModGrid_Solid';
  const style = `${g.style[0].toUpperCase()}${g.style.slice(1)}`;
  return `ModGrid_${style}_${g.spacingEu}eu_${g.texelsPerMeter}ppm_${gridSignature(g).slice(0, 6)}`;
}

/** Matte material shared by every piece with the same grid. Pieces tint it with their own color. */
export function gridMaterialDefinition(settings, { id = gridMaterialId(settings), textureId = null } = {}) {
  const uvScale = gridTextureLayout(settings)?.uvScale ?? 1;
  return {
    id,
    name: gridAssetName(settings),
    baseColor: '#ffffff',
    baseColorMapId: textureId,
    roughness: 0.85,
    metalness: 0.02,
    reflective: false,
    envMapIntensity: 0,
    uvScale: { x: uvScale, y: uvScale },
  };
}
