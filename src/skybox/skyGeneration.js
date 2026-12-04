/**
 * Pure rules for generating a sky panorama with OpenAI image generation (no network, no React).
 *
 * The dev server (`src/dev/openai/openaiSkyImage.js`) and the Skybox workspace both read these,
 * so the sizes and prices shown to the author are the ones the server enforces.
 *
 * Sources (checked 2026-12-03 against the OpenAI image generation guide):
 * - gpt-image-2 supports custom WIDTHxHEIGHT sizes. Width and height are multiples of 16,
 *   the aspect ratio is between 1:3 and 3:1, no edge exceeds 3840, and the pixel count is
 *   between 655,360 and 8,294,400.
 * - gpt-image-2 square (1024x1024) output prices per image: low $0.006, medium $0.053, high $0.211.
 *   No 2:1 price is documented, so the estimate scales the square price by pixel count.
 *   It is an estimate, not a quote.
 */
import { isPanoramaAspect } from './skyImage.js';

export const SKY_GENERATION_MODEL = 'gpt-image-2';

/** Every size is exactly 2:1 and meets the documented size rules above. */
export const SKY_GENERATION_SIZES = Object.freeze([
  Object.freeze({ id: '2048x1024', width: 2048, height: 1024 }),
  Object.freeze({ id: '3072x1536', width: 3072, height: 1536 }),
  Object.freeze({ id: '3840x1920', width: 3840, height: 1920 }),
]);

export const SKY_GENERATION_QUALITIES = Object.freeze(['low', 'medium', 'high']);
export const SKY_GENERATION_DEFAULT_QUALITY = 'medium';
export const SKY_GENERATION_DEFAULT_SIZE_ID = SKY_GENERATION_SIZES[0].id;

/** Documented gpt-image-2 price for one 1024x1024 image, USD. */
export const SKY_GENERATION_SQUARE_USD = Object.freeze({ low: 0.006, medium: 0.053, high: 0.211 });

export const SKY_GENERATION_MAX_PROMPT_CHARS = 800;

/**
 * Appended to every author prompt. It asks for a panorama that wraps around the horizon, which is
 * what the sky image needs. The author's prompt is kept in front of it, unchanged.
 */
export const SKY_GENERATION_PROMPT_SUFFIX = [
  'Seamless 360-degree equirectangular panorama of a sky, exactly 2:1 aspect ratio.',
  'The left and right edges must match so the image wraps around the horizon with no seam.',
  'No text, no logos, no watermark, no people, no frame, no border.',
].join(' ');

export function findSkyGenerationSize(id) {
  return SKY_GENERATION_SIZES.find((s) => s.id === id) || null;
}

/** Pixel-scaled estimate from the documented square price. Returns USD rounded to 1e-6. */
export function estimateSkyImageUsd(width, height, quality) {
  const base = SKY_GENERATION_SQUARE_USD[quality];
  if (!base) return 0;
  const pixels = Number(width) * Number(height);
  const usd = base * (pixels / (1024 * 1024));
  return Math.round(usd * 1e6) / 1e6;
}

/** The exact prompt text sent to the model. */
export function buildSkyGenerationPrompt(authorPrompt) {
  return `${String(authorPrompt || '').trim()}. ${SKY_GENERATION_PROMPT_SUFFIX}`;
}

/**
 * Checks a request from the Skybox workspace. Throws an Error with code `BAD_REQUEST`.
 * @returns {{ prompt: string, sizeId: string, quality: string }}
 */
export function normalizeSkyGenerationRequest(raw = {}) {
  const prompt = String(raw?.prompt ?? '').trim();
  if (!prompt) throw badRequest('Describe the sky before estimating');
  if (prompt.length > SKY_GENERATION_MAX_PROMPT_CHARS) {
    throw badRequest(`The prompt is longer than ${SKY_GENERATION_MAX_PROMPT_CHARS} characters`);
  }
  const sizeId = String(raw?.sizeId ?? '');
  if (!findSkyGenerationSize(sizeId)) throw badRequest('Choose a supported sky size');
  const quality = String(raw?.quality ?? '');
  if (!SKY_GENERATION_QUALITIES.includes(quality)) throw badRequest('Choose a supported quality');
  return { prompt, sizeId, quality };
}

/**
 * Reads width and height from a PNG's IHDR chunk. Returns null for anything that is not a PNG.
 * @param {Uint8Array} bytes
 */
export function readPngSize(bytes) {
  if (!bytes || bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return null;
  }
  const type = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (type !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Panorama check on a generated image. Returns a reason string, or null when it is 2:1. */
export function skyGenerationAspectProblem(size) {
  if (!size) return 'the image is not a PNG this editor can read';
  if (isPanoramaAspect(size.width, size.height)) return null;
  return `the model returned ${size.width}×${size.height}, not 2:1`;
}

function badRequest(message) {
  const err = new Error(message);
  err.code = 'BAD_REQUEST';
  return err;
}
