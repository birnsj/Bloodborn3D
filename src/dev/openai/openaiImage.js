/**
 * OpenAI sky image generation (dev server only). Estimate first, then one approved request.
 * Network calls are injected (`fetchImpl`) so tests never bill.
 *
 * Source facts (OpenAI image guide, checked 2026-12-04): Sunburst and Flare models accept custom
 * `WIDTHxHEIGHT` sizes (multiples of 16, aspect between 1:3 and 3:1, edges up to 3840, 655,360 to
 * 8,294,400 pixels). Resolutions above 2560x1440 are experimental, so we offer only sizes below that.
 * Output is billed at $30 per million image output tokens; text input at $5 per million.
 */
import { randomUUID } from 'node:crypto';
import { isPanoramaAspect } from '../../skybox/skyImage.js';
import { readOpenAiKeyDoc } from './openaiSession.js';

/** Flare is the fast everyday model; the guide lists it beside Sunburst for image generation. */
export const IMAGE_MODEL = 'gpt-image-2.6-flare';

/** Fixed quality for this feature. The guide's `medium` is a middle setting; it is not user-chosen. */
export const IMAGE_QUALITY = 'medium';

export const IMAGE_PRICING = {
  textInputPerMillion: 5,
  imageOutputPerMillion: 30,
};

/** The only sizes the editor offers: all 2:1 and below 2560x1440 (not experimental). */
export const IMAGE_SIZE_CHOICES = Object.freeze([
  { size: '2048x1024', label: '2048 × 1024 (2K panorama)' },
  { size: '2560x1280', label: '2560 × 1280 (larger panorama)' },
]);

/**
 * Output-token allowance for the estimate, per 1024×1024 square at `medium` quality (the
 * `gpt-image-1` figure from the guide's historical table). Scaled by pixel count for other sizes.
 * This is a PROXY. The guide does not give per-size tokens for the Flare model in static text;
 * they come from its interactive calculator. Replace this with the calculator figure before relying on
 * the estimate. The gate still protects spend: nothing is billed without an approved estimate.
 */
export const IMAGE_PROXY_SQUARE_OUTPUT_TOKENS = 1056;

export const IMAGE_PROMPT_MAX_CHARS = 1000;

const ESTIMATE_TTL_MS = 10 * 60 * 1000;

/** @type {Map<string, object>} */
const estimates = new Map();

export function clearOpenAiImageState() {
  estimates.clear();
}

export function imageSizeChoice(size) {
  return IMAGE_SIZE_CHOICES.find((c) => c.size === size) || null;
}

function parseSize(size) {
  const match = /^(\d+)x(\d+)$/.exec(String(size || ''));
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}

/** Rough output-token figure for a size: the square proxy scaled by pixel count. */
export function estimateImageOutputTokens(size) {
  const dims = parseSize(size);
  if (!dims) return 0;
  const pixels = dims.width * dims.height;
  return Math.ceil(IMAGE_PROXY_SQUARE_OUTPUT_TOKENS * (pixels / (1024 * 1024)));
}

export function estimateImageCostUsd({ size, promptChars = 0 }) {
  const textTokens = Math.max(1, Math.ceil(Number(promptChars) / 4));
  const usd = (textTokens / 1e6) * IMAGE_PRICING.textInputPerMillion
    + (estimateImageOutputTokens(size) / 1e6) * IMAGE_PRICING.imageOutputPerMillion;
  return Math.round(usd * 1e6) / 1e6;
}

function formatUsd(usd) {
  const n = Number(usd) || 0;
  return n < 0.01 ? `~$${n.toFixed(4)}` : `~$${n.toFixed(3)}`;
}

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Reads width and height from a PNG header. Returns null when the bytes are not a PNG, so a
 * non-PNG reply is rejected before anything is saved.
 * @param {Uint8Array} bytes
 */
export function readPngDimensions(bytes) {
  const buf = Buffer.from(bytes);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(signature)) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function createImageEstimate({ prompt, size } = {}) {
  const text = String(prompt || '').trim();
  if (!text) throw fail('EMPTY_PROMPT', 'Describe the sky before estimating');
  if (text.length > IMAGE_PROMPT_MAX_CHARS) {
    throw fail('PROMPT_TOO_LONG', `Keep the description under ${IMAGE_PROMPT_MAX_CHARS} characters`);
  }
  const choice = imageSizeChoice(size);
  if (!choice) throw fail('BAD_SIZE', 'Choose one of the offered sky sizes');

  const estimatedUsd = estimateImageCostUsd({ size: choice.size, promptChars: text.length });
  const estimateId = randomUUID();
  estimates.set(estimateId, {
    estimateId,
    prompt: text,
    size: choice.size,
    createdAt: Date.now(),
    spent: false,
  });
  return {
    ok: true,
    estimateId,
    model: IMAGE_MODEL,
    quality: IMAGE_QUALITY,
    size: choice.size,
    estimatedUsd,
    estimatedUsdLabel: formatUsd(estimatedUsd),
    costIsProxy: true,
  };
}

function getLiveImageEstimate(estimateId) {
  const record = estimates.get(estimateId);
  if (!record) throw fail('ESTIMATE_NOT_FOUND', 'Estimate not found or expired — estimate again');
  if (Date.now() - record.createdAt > ESTIMATE_TTL_MS) {
    estimates.delete(estimateId);
    throw fail('ESTIMATE_EXPIRED', 'Estimate expired — estimate again');
  }
  if (record.spent) throw fail('ALREADY_SPENT', 'This estimate was already spent');
  return record;
}

/**
 * One billed request per approved estimate. The estimate is spent before the call, so a second
 * click cannot bill again. A network failure before any reply returns the estimate to unspent.
 * @param {object} args
 * @param {string} args.projectRoot
 * @param {string} args.estimateId
 * @param {boolean} args.confirmSpend
 * @param {(url: string, init: RequestInit) => Promise<Response>} [args.fetchImpl]
 */
export async function approveAndGenerateImage({
  projectRoot,
  estimateId,
  confirmSpend = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!confirmSpend) throw fail('APPROVAL_REQUIRED', 'confirmSpend required');
  const record = getLiveImageEstimate(estimateId);
  const doc = await readOpenAiKeyDoc(projectRoot);
  if (!doc.apiKey) throw fail('NO_API_KEY', 'OpenAI API key not set — Edit → Settings');

  record.spent = true;

  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${doc.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: IMAGE_MODEL,
        prompt: record.prompt,
        size: record.size,
        quality: IMAGE_QUALITY,
        output_format: 'png',
        n: 1,
      }),
    });
  } catch (err) {
    record.spent = false;
    throw fail('NETWORK', String(err?.message || err || 'Network error'));
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    record.spent = false;
    throw fail('BAD_RESPONSE', 'Invalid JSON from OpenAI');
  }

  if (!response.ok) {
    // Ambiguous: the request may have been billed, so the estimate stays spent.
    const message = payload?.error?.message || `OpenAI HTTP ${response.status}`;
    const err = fail(response.status === 401 ? 'AUTH' : 'PROVIDER', message);
    err.status = response.status;
    throw err;
  }

  const b64 = payload?.data?.[0]?.b64_json;
  if (typeof b64 !== 'string' || !b64) throw fail('NO_IMAGE', 'OpenAI returned no image');

  const bytes = Buffer.from(b64, 'base64');
  const dims = readPngDimensions(bytes);
  if (!dims) throw fail('NOT_PNG', 'OpenAI returned an image that is not a PNG, so nothing was saved');
  if (!isPanoramaAspect(dims.width, dims.height)) {
    throw fail(
      'NOT_PANORAMA',
      `OpenAI returned ${dims.width}×${dims.height}, not 2:1, so nothing was saved. The request was billed.`,
    );
  }

  estimates.delete(estimateId);
  return {
    ok: true,
    model: IMAGE_MODEL,
    size: record.size,
    width: dims.width,
    height: dims.height,
    pngBase64: b64,
    estimateId,
  };
}
