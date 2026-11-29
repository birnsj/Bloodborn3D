import {
  LENSFLARE_TEXTURE_SIZE,
  getLensflareTextureRecipe,
  bakeLensflareLuminanceField,
} from './lensflareTextureRecipes.js';

/**
 * Bake a procedural lensflare recipe to a PNG File (browser canvas).
 * @param {string} recipeId
 * @param {{ size?: number, name?: string, smoothness?: number }} [options]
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
  const smoothness = Number.isFinite(Number(options.smoothness))
    ? Number(options.smoothness)
    : 0;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not create 2D canvas context for lensflare bake');

  const field = bakeLensflareLuminanceField(recipe.sample, size, smoothness);
  const image = ctx.createImageData(size, size);
  const data = image.data;
  for (let i = 0; i < field.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)));
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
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
