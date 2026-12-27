/**
 * Regenerate CC0 procedural lensflare sprites (white RGB + luminance alpha).
 * Usage: node scripts/generate-lensflare-textures.mjs
 *
 * Samplers live in src/lensflare/lensflareTextureRecipes.js (shared with the editor baker).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  LENSFLARE_TEXTURE_RECIPES,
  LENSFLARE_TEXTURE_SIZE,
  recipeBorderMax,
  sampleRecipeToField,
  encodeLensflareRgba,
} from '../src/lensflare/lensflareTextureRecipes.js';
import { encodePng } from './lib/png.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/assets/Engine Content/Textures');
const SIZE = LENSFLARE_TEXTURE_SIZE;

function writePng(filePath, size, sample) {
  const rgba = Buffer.from(encodeLensflareRgba(sampleRecipeToField(sample, size)));
  fs.writeFileSync(filePath, encodePng(size, size, rgba, { level: 9 }));
}

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const recipe of LENSFLARE_TEXTURE_RECIPES) {
  const out = path.join(OUT_DIR, recipe.fileName);
  writePng(out, SIZE, recipe.sample);
  console.log(recipe.fileName, 'borderMax', recipeBorderMax(recipe.sample, SIZE).toFixed(4));
}
