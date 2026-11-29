import { useEffect, useRef } from 'react';
import {
  bakeLensflareLuminanceField,
  getLensflareTextureRecipe,
} from '../../lensflare/lensflareTextureRecipes.js';

const PREVIEW_SIZE = 128;

/**
 * Live thumbnail of the Generate shape + Smooth amount (before baking a PNG).
 */
export function LensflareGeneratePreview({ recipeId, smoothness = 0 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const recipe = getLensflareTextureRecipe(recipeId);
    if (!canvas || !recipe) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const field = bakeLensflareLuminanceField(recipe.sample, PREVIEW_SIZE, smoothness);
    const image = ctx.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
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
  }, [recipeId, smoothness]);

  return (
    <canvas
      ref={canvasRef}
      className="bb-lensflare-editor__generate-preview"
      width={PREVIEW_SIZE}
      height={PREVIEW_SIZE}
      aria-label="Generate texture preview"
      title="Preview of Generate shape + Smooth (click Generate… to import)"
    />
  );
}
