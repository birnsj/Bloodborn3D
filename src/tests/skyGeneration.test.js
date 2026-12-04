import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  SKY_GENERATION_DEFAULT_QUALITY,
  SKY_GENERATION_MAX_PROMPT_CHARS,
  SKY_GENERATION_MODEL,
  SKY_GENERATION_PROMPT_SUFFIX,
  SKY_GENERATION_SIZES,
  buildSkyGenerationPrompt,
  estimateSkyImageUsd,
  normalizeSkyGenerationRequest,
  readPngSize,
  skyGenerationAspectProblem,
} from '../skybox/skyGeneration.js';
import { isPanoramaAspect } from '../skybox/skyImage.js';
import {
  clearSkyImageSessionState,
  createSkyImageEstimate,
  generateSkyImageOpenAi,
} from '../dev/openai/openaiSkyImage.js';
import { writeOpenAiKeyDoc } from '../dev/openai/openaiSession.js';

function codeOf(fn) {
  try {
    fn();
  } catch (err) {
    return err.code;
  }
  return null;
}

/** The first 33 bytes of a PNG: signature plus the IHDR chunk, which is all the reader needs. */
function pngHeader(width, height) {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe('sky generation rules', () => {
  it('offers only 2:1 sizes that the documented gpt-image-2 limits allow', () => {
    for (const s of SKY_GENERATION_SIZES) {
      expect(isPanoramaAspect(s.width, s.height)).toBe(true);
      expect(s.width % 16).toBe(0);
      expect(s.height % 16).toBe(0);
      expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(3840);
      const pixels = s.width * s.height;
      expect(pixels).toBeGreaterThanOrEqual(655360);
      expect(pixels).toBeLessThanOrEqual(8294400);
    }
    expect(SKY_GENERATION_MODEL).toBe('gpt-image-2');
  });

  it('prices a square at the documented gpt-image-2 rate and scales by pixel count', () => {
    expect(estimateSkyImageUsd(1024, 1024, 'low')).toBe(0.006);
    expect(estimateSkyImageUsd(1024, 1024, 'medium')).toBe(0.053);
    expect(estimateSkyImageUsd(1024, 1024, 'high')).toBe(0.211);
    expect(estimateSkyImageUsd(2048, 1024, 'medium')).toBeCloseTo(0.106, 6);
    expect(estimateSkyImageUsd(2048, 1024, 'nope')).toBe(0);
  });

  it('keeps the author prompt first and appends the panorama instructions', () => {
    const text = buildSkyGenerationPrompt('  stormy dusk  ');
    expect(text.startsWith('stormy dusk. ')).toBe(true);
    expect(text.endsWith(SKY_GENERATION_PROMPT_SUFFIX)).toBe(true);
  });

  it('validates requests and reports BAD_REQUEST', () => {
    const ok = normalizeSkyGenerationRequest({
      prompt: ' clear sky ', sizeId: SKY_GENERATION_SIZES[0].id, quality: SKY_GENERATION_DEFAULT_QUALITY,
    });
    expect(ok).toEqual({ prompt: 'clear sky', sizeId: '2048x1024', quality: 'medium' });
    const long = 'a'.repeat(SKY_GENERATION_MAX_PROMPT_CHARS + 1);
    const bad = [
      { prompt: '  ', sizeId: '2048x1024', quality: 'low' },
      { prompt: 'x', sizeId: '1024x1024', quality: 'low' },
      { prompt: 'x', sizeId: '2048x1024', quality: 'ultra' },
      { prompt: long, sizeId: '2048x1024', quality: 'low' },
    ];
    for (const raw of bad) {
      expect(codeOf(() => normalizeSkyGenerationRequest(raw))).toBe('BAD_REQUEST');
    }
  });

  it('reads PNG dimensions from the IHDR chunk and rejects other bytes', () => {
    expect(readPngSize(new Uint8Array(pngHeader(3840, 1920)))).toEqual({ width: 3840, height: 1920 });
    expect(readPngSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBeNull();
    expect(readPngSize(null)).toBeNull();
  });

  it('flags a returned image that is not 2:1 and names its size', () => {
    expect(skyGenerationAspectProblem({ width: 2048, height: 1024 })).toBeNull();
    expect(skyGenerationAspectProblem({ width: 1024, height: 1024 })).toMatch(/1024×1024, not 2:1/);
    expect(skyGenerationAspectProblem(null)).toMatch(/not a PNG/);
  });
});

describe('sky generation session (dev server)', () => {
  /** @type {string} */
  let root;

  beforeEach(async () => {
    clearSkyImageSessionState();
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-sky-gen-'));
  });

  afterEach(async () => {
    clearSkyImageSessionState();
    await fs.rm(root, { recursive: true, force: true });
  });

  const request = { prompt: 'dusk over a dry plain', sizeId: '2048x1024', quality: 'medium' };

  it('refuses to estimate without a saved key', async () => {
    await expect(createSkyImageEstimate({ projectRoot: root, request }))
      .rejects.toMatchObject({ code: 'NO_API_KEY' });
  });

  it('estimates without any network call and never returns the key', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const est = await createSkyImageEstimate({ projectRoot: root, request });
    expect(est.ok).toBe(true);
    expect(est.model).toBe('gpt-image-2');
    expect(est.width).toBe(2048);
    expect(est.height).toBe(1024);
    expect(est.estimatedUsd).toBeCloseTo(0.106, 6);
    expect(est.estimatedUsdLabel).toMatch(/^~/);
    expect(JSON.stringify(est)).not.toContain('sk-test-key');
  });

  it('does not spend without confirmSpend, and spends an estimate only once', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const est = await createSkyImageEstimate({ projectRoot: root, request });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ b64_json: pngHeader(2048, 1024).toString('base64') }] }),
    }));

    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: false, fetchImpl,
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
    expect(fetchImpl).not.toHaveBeenCalled();

    const done = await generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    });
    expect(done.width).toBe(2048);
    expect(done.height).toBe(1024);
    expect(typeof done.imageBase64).toBe('string');
    expect(fetchImpl).toHaveBeenCalledOnce();

    const init = fetchImpl.mock.calls[0][1];
    expect(init.headers.Authorization).toBe('Bearer sk-test-key-12345678');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'gpt-image-2', size: '2048x1024', quality: 'medium', n: 1, output_format: 'png',
    });
    expect(body.prompt).toBe(buildSkyGenerationPrompt(request.prompt));

    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'ESTIMATE_NOT_FOUND' });
  });

  it('rejects a returned image that is not 2:1 and returns no image', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const est = await createSkyImageEstimate({ projectRoot: root, request });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ b64_json: pngHeader(1024, 1024).toString('base64') }] }),
    }));
    const err = await generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    }).catch((e) => e);
    expect(err.code).toBe('NOT_PANORAMA');
    expect(err.message).toMatch(/1024×1024/);
    expect(err.message).toMatch(/not cropped or stretched/);
  });

  it('keeps the estimate spent when OpenAI answers with an error after the request was sent', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const est = await createSkyImageEstimate({ projectRoot: root, request });
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: 'Bad size' } }),
    }));
    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'PROVIDER', message: 'Bad size' });
    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'ALREADY_SPENT' });
  });

  it('frees the estimate when the network call never reached OpenAI', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const est = await createSkyImageEstimate({ projectRoot: root, request });
    const fetchImpl = vi.fn(async () => { throw new Error('offline'); });
    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'NETWORK' });
    fetchImpl.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ b64_json: pngHeader(2048, 1024).toString('base64') }] }),
    });
    await expect(generateSkyImageOpenAi({
      projectRoot: root, estimateId: est.estimateId, confirmSpend: true, fetchImpl,
    })).resolves.toMatchObject({ width: 2048 });
  });
});
