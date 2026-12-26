import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MEASURE_CELL_EU,
  MEASURE_TEXTURE_FOLDER,
  MEASURE_TEXTURES,
  MEASURE_TILE_EU,
  measureAssets,
  measureMaterialDefinition,
  measureTextureLabels,
  normalizeGridSettings,
  resolveMeasureAssets,
} from '../materials/modularGridSpec.js';
import { createMeasureTextureCanvas } from '../editor/modularPieces/measureTextureCanvas.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS = path.join(ROOT, 'public', 'assets');

function pngSize(file) {
  const bytes = fs.readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('modular measuring textures', () => {
  it('keeps six saved 1 m maps at the chosen densities', () => {
    expect(MEASURE_TEXTURES.map((entry) => entry.id)).toEqual(['128', '256', '512', '1024', '2048', '4096']);
    expect(MEASURE_TILE_EU).toBe(100);
    expect(MEASURE_CELL_EU).toBe(25);
    const shades = MEASURE_TEXTURES.map((entry) => `${entry.shade.light}|${entry.shade.dark}`);
    expect(new Set(shades).size).toBe(6);
    for (const entry of MEASURE_TEXTURES) {
      expect(entry.sizePx).toBe(entry.texelsPerMeter);
      expect(entry.sizePx / (MEASURE_TILE_EU / 100)).toBe(entry.texelsPerMeter);
    }
    expect(normalizeGridSettings({ style: 'solid' })).toMatchObject({ style: 'solid', measure: 'solid' });
    expect(normalizeGridSettings({ style: 'labeled', spacingEu: 64, texelsPerMeter: 256 }))
      .toMatchObject({ style: 'measure', measure: '256' });
    expect(normalizeGridSettings({ texelsPerMeter: 192 })).toMatchObject({ measure: '2048' });
    expect(normalizeGridSettings({ texelsPerMeter: 4096 })).toMatchObject({ measure: '4096' });
  });

  it('describes a matte 1 m material that repeats the saved tile', () => {
    const entry = MEASURE_TEXTURES.find((item) => item.id === '2048');
    expect(measureMaterialDefinition(entry, { textureId: entry.textureId })).toMatchObject({
      id: entry.materialId,
      baseColorMapId: entry.textureId,
      uvScale: { x: 1, y: 1 },
      envMapIntensity: 0,
    });
    expect(measureAssets({ style: 'solid' })).toEqual({ materialId: null, textureId: null, texture: null });
  });

  it('draws a labeled 1 m tile on the preview', () => {
    const texts = [];
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillRect() {},
        strokeRect() {},
        fillText: (text) => texts.push(text),
        set fillStyle(_value) {},
        set strokeStyle(_value) {},
        set lineWidth(_value) {},
        set font(_value) {},
        set textAlign(_value) {},
        set textBaseline(_value) {},
      }),
    };
    createMeasureTextureCanvas({ measure: '2048' }, { createElement: () => canvas }, 400);
    expect(canvas.width).toBe(400);
    expect(texts).toEqual(measureTextureLabels(MEASURE_TEXTURES.find((entry) => entry.id === '2048')));
    expect(texts[0]).toBe('2048 px');
    expect(measureTextureLabels(MEASURE_TEXTURES.find((entry) => entry.id === '128'))[0]).toBe('128 px');
    expect(measureTextureLabels(MEASURE_TEXTURES.find((entry) => entry.id === '4096'))[2]).toBe('4096 px/m');
  });

  it('ships the six Engine Content textures and materials', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ASSETS, 'registry.json'), 'utf8'));
    for (const entry of MEASURE_TEXTURES) {
      const texture = registry.assets.find((asset) => asset.id === entry.textureId);
      const material = registry.assets.find((asset) => asset.id === entry.materialId);
      expect(texture?.folder).toBe(MEASURE_TEXTURE_FOLDER);
      expect(texture?.path).toBe(`${MEASURE_TEXTURE_FOLDER}/${entry.textureId}.png`);
      expect(material?.folder).toBe('Engine Content/Modular Pieces/Materials');
      expect(pngSize(path.join(ASSETS, texture.path))).toEqual({ width: entry.sizePx, height: entry.sizePx });
      const definition = JSON.parse(fs.readFileSync(path.join(ASSETS, material.path), 'utf8'));
      expect(definition.baseColorMapId).toBe(entry.textureId);
      expect(definition.uvScale).toEqual({ x: 1, y: 1 });
    }
    expect(registry.assets.some((asset) => asset.id === 'tex_bb5206bed003')).toBe(false);
    expect(registry.assets.some((asset) => asset.id === 'mat_modgrid_f75dd92a2086')).toBe(false);
  });

  it('refuses export when a saved map is missing', () => {
    expect(() => resolveMeasureAssets({ measure: '2048' }, { assets: [] }))
      .toThrow(/Measure 2048 is missing/);
    expect(resolveMeasureAssets({ style: 'solid' }, { assets: [] }))
      .toMatchObject({ materialId: null, textureId: null });
  });
});
