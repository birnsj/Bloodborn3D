import {
  LENSFLARE_TEXTURE_SIZE,
  getLensflareTextureRecipe,
} from './lensflareTextureRecipes.js';

/**
 * Bake a procedural lensflare recipe to a PNG File (browser canvas).
 * @param {string} recipeId
 * @param {{ size?: number, name?: string }} [options]
 * @returns {Promise<File>}
 */
export async function bakeLensflareTexturePng(recipeId, options = {}) {
  const recipe = getLensflareTextureRecipe(recipeId);
  if (!recipe) {
    throw new Error(`Unknown lensflare texture recipe: ${recipeId}`);
  }
  const size = Number.isFinite(Number(options.size))
    ? Math.max(64, Math.min(1024, Math.round(Number(options.size))))
    : LENSFLARE_TEXTURE_SIZE;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not create 2D canvas context for lensflare bake');

  const image = ctx.createImageData(size, size);
  const data = image.data;
  const sample = recipe.sample;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, Math.round(sample(x, y, size) * 255)));
      const i = (y * size + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('PNG encode failed'));
    }, 'image/png');
  });

  const fileName = options.name
    ? `${String(options.name).replace(/[^\w.-]+/g, '_')}.png`
    : recipe.fileName.replace(/\.png$/i, '') + `_${Date.now()}.png`;

  return new File([blob], fileName, { type: 'image/png' });
}
