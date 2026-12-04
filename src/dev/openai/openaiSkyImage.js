/**
 * OpenAI sky panorama generation: estimate, then one billed generation per approval.
 * Same gate as the Ask chat (`openaiSession.js`): nothing is billed without `confirmSpend`
 * on an unspent, unexpired estimate. The key is read here and never returned to the client.
 * Network calls are injected for tests.
 */
import { randomUUID } from 'node:crypto';
import { formatAskCostUsd } from './openaiModels.js';
import { readOpenAiKeyDoc } from './openaiSession.js';
import {
  SKY_GENERATION_MODEL,
  buildSkyGenerationPrompt,
  estimateSkyImageUsd,
  findSkyGenerationSize,
  normalizeSkyGenerationRequest,
  readPngSize,
  skyGenerationAspectProblem,
} from '../../skybox/skyGeneration.js';

/** @type {Map<string, object>} */
const estimates = new Map();
const ESTIMATE_TTL_MS = 10 * 60 * 1000;

export function clearSkyImageSessionState() {
  estimates.clear();
}

/**
 * Prices one generation without calling the network. The key is required up front so the author
 * does not approve a spend that could not run.
 */
export async function createSkyImageEstimate({ projectRoot, request } = {}) {
  const req = normalizeSkyGenerationRequest(request);
  const size = findSkyGenerationSize(req.sizeId);
  const doc = await readOpenAiKeyDoc(projectRoot);
  if (!doc.apiKey) throw codedError('NO_API_KEY', 'OpenAI API key not set — Edit → Settings');

  const estimatedUsd = estimateSkyImageUsd(size.width, size.height, req.quality);
  const estimateId = randomUUID();
  estimates.set(estimateId, {
    estimateId,
    prompt: buildSkyGenerationPrompt(req.prompt),
    sizeId: size.id,
    width: size.width,
    height: size.height,
    quality: req.quality,
    estimatedUsd,
    createdAt: Date.now(),
    spent: false,
  });
  return {
    ok: true,
    estimateId,
    model: SKY_GENERATION_MODEL,
    sizeId: size.id,
    width: size.width,
    height: size.height,
    quality: req.quality,
    estimatedUsd,
    estimatedUsdLabel: formatAskCostUsd(estimatedUsd),
    estimateBasis: 'Scaled from the documented 1024×1024 price by pixel count. Not a quote.',
  };
}

function getLiveEstimate(estimateId) {
  const record = estimates.get(estimateId);
  if (!record) throw codedError('ESTIMATE_NOT_FOUND', 'Estimate not found or expired — estimate again');
  if (Date.now() - record.createdAt > ESTIMATE_TTL_MS) {
    estimates.delete(estimateId);
    throw codedError('ESTIMATE_EXPIRED', 'Estimate expired — estimate again');
  }
  if (record.spent) throw codedError('ALREADY_SPENT', 'This estimate was already spent');
  return record;
}

/**
 * Spends one estimate: one image request. Returns the PNG as base64 for the client to import.
 * An image that is not 2:1 is rejected and not returned (no crop or stretch). It is still billed.
 * @param {(url: string, init: RequestInit) => Promise<Response>} [args.fetchImpl]
 */
export async function generateSkyImageOpenAi({
  projectRoot,
  estimateId,
  confirmSpend = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!confirmSpend) throw codedError('APPROVAL_REQUIRED', 'confirmSpend required');
  const record = getLiveEstimate(estimateId);
  const doc = await readOpenAiKeyDoc(projectRoot);
  if (!doc.apiKey) throw codedError('NO_API_KEY', 'OpenAI API key not set — Edit → Settings');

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
        model: SKY_GENERATION_MODEL,
        prompt: record.prompt,
        size: record.sizeId,
        quality: record.quality,
        n: 1,
        output_format: 'png',
      }),
    });
  } catch (err) {
    // No response means the request never reached OpenAI, so the estimate can be used again.
    record.spent = false;
    throw codedError('NETWORK', String(err?.message || err || 'Network error'));
  }

  // From here on the request may have been billed, so the estimate stays spent.
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw codedError('BAD_RESPONSE', 'Invalid JSON from OpenAI');
  }
  if (!response.ok) {
    const message = payload?.error?.message || `OpenAI HTTP ${response.status}`;
    throw codedError(response.status === 401 ? 'AUTH' : 'PROVIDER', message, response.status);
  }

  const imageBase64 = payload?.data?.[0]?.b64_json;
  if (typeof imageBase64 !== 'string' || !imageBase64) {
    throw codedError('EMPTY_REPLY', 'OpenAI returned no image');
  }
  estimates.delete(estimateId);

  const bytes = new Uint8Array(Buffer.from(imageBase64, 'base64'));
  const size = readPngSize(bytes);
  const problem = skyGenerationAspectProblem(size);
  if (problem) {
    throw codedError(
      'NOT_PANORAMA',
      `Not saved: ${problem}. A sky must be 2:1, so it was not cropped or stretched. The generation was billed; try again with a new estimate.`,
    );
  }
  return {
    ok: true,
    model: SKY_GENERATION_MODEL,
    sizeId: record.sizeId,
    width: size.width,
    height: size.height,
    quality: record.quality,
    imageBase64,
    usage: payload.usage ?? null,
  };
}

function codedError(code, message, status) {
  const err = new Error(message);
  err.code = code;
  if (status) err.status = status;
  return err;
}
