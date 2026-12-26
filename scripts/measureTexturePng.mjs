/**
 * Writes one saved measuring map. Mixed maps are 1 m tiles whose nested 50 / 25 / 5 eu
 * boxes are shades of that map's color. Measure 1M copies the saved 16 × 16 checkerboard PNG.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEASURE_GRID_LINES, measureTextureLabels } from '../src/materials/modularGridSpec.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'render-measure-texture.ps1');

function gridSpec() {
  return MEASURE_GRID_LINES.map((line) => String(line.spacingEu)).join(';');
}

const METER_SOURCE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'measure-1m.png');

/** @returns {Buffer} PNG bytes for one labeled measuring tile. */
export function renderMeasureTexturePng(entry) {
  if (entry.style === 'meter') {
    const png = fs.readFileSync(METER_SOURCE);
    if (png.length < 500) throw new Error(`Could not read ${entry.textureName}.`);
    return png;
  }
  const labels = measureTextureLabels(entry);
  const tmp = path.join(os.tmpdir(), `bb-measure-${entry.textureId}-${process.pid}.png`);
  const result = spawnSync('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', SCRIPT,
    '-SizePx', String(entry.sizePx),
    '-OutPath', tmp,
    '-Title', labels[0],
    '-Line2', labels[1],
    '-Line3', labels[2],
    '-Line4', labels[3],
    '-Light', entry.shade.light.replace('#', ''),
    '-Dark', entry.shade.dark.replace('#', ''),
    '-Border', entry.shade.border.replace('#', ''),
    '-Ink', entry.shade.ink.replace('#', ''),
    '-GridSpec', gridSpec(),
    '-Style', entry.style || 'mixed',
  ], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `Could not draw ${entry.textureName}.`);
  }
  const png = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  if (png.length < 500) {
    throw new Error(`Could not draw ${entry.textureName}.`);
  }
  return png;
}
