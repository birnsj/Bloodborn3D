import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  IMAGE_MODEL,
  approveAndGenerateImage,
  clearOpenAiImageState,
  createImageEstimate,
  estimateImageCostUsd,
  readPngDimensions,
} from '../dev/openai/openaiImage.js';
import { clearOpenAiSessionState, writeOpenAiKeyDoc } from '../dev/openai/openaiSession.js';

/** A 24-byte PNG header with the given size. The parser reads only the header, so no pixel data is needed. */
function pngHeader(width, height) {
  const buf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function replyWith(bytes, { status = 200 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ data: [{ b64_json: bytes.toString('base64') }] }),
  };
}

const KEY = 'sk-test-image-key-abcdefgh';

describe('sky image PNG header', () => {
  it('reads width and height from a PNG header and rejects other bytes', () => {
    expect(readPngDimensions(pngHeader(2048, 1024))).toEqual({ width: 2048, height: 1024 });
    expect(readPngDimensions(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBeNull();
  });
});

describe('sky image estimate', () => {
  beforeEach(() => clearOpenAiImageState());

  it('rejects an empty or overlong prompt and an unoffered size', () => {
    const codeOf = (fn) => {
      try { fn(); } catch (err) { return err.code; }
      return null;
    };
    expect(codeOf(() => createImageEstimate({ prompt: '   ', size: '2048x1024' }))).toBe('EMPTY_PROMPT');
    expect(codeOf(() => createImageEstimate({ prompt: 'x'.repeat(1001), size: '2048x1024' }))).toBe('PROMPT_TOO_LONG');
    expect(codeOf(() => createImageEstimate({ prompt: 'blue sky', size: '1024x1024' }))).toBe('BAD_SIZE');
  });

  it('returns a cost estimate labelled as a proxy, using the Flare model', () => {
    const quote = createImageEstimate({ prompt: 'a clear blue sky with soft clouds', size: '2048x1024' });
    expect(quote.model).toBe(IMAGE_MODEL);
    expect(quote.size).toBe('2048x1024');
    expect(quote.costIsProxy).toBe(true);
    expect(quote.estimatedUsd).toBeGreaterThan(0);
    expect(quote.estimatedUsdLabel.startsWith('~$')).toBe(true);
    // A larger offered size costs more.
    expect(estimateImageCostUsd({ size: '2560x1280', promptChars: 40 }))
      .toBeGreaterThan(estimateImageCostUsd({ size: '2048x1024', promptChars: 40 }));
  });
});

describe('sky image generation gate', () => {
  /** @type {string} */
  let root;

  beforeEach(async () => {
    clearOpenAiSessionState();
    clearOpenAiImageState();
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-openai-image-'));
    await writeOpenAiKeyDoc(root, KEY);
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  async function estimate(size = '2048x1024') {
    return createImageEstimate({ prompt: 'a clear blue sky', size });
  }

  it('does not call the network without confirmSpend', async () => {
    const quote = await estimate();
    const fetchImpl = vi.fn();
    await expect(approveAndGenerateImage({ projectRoot: root, estimateId: quote.estimateId, fetchImpl }))
      .rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not call the network without a saved key', async () => {
    await writeOpenAiKeyDoc(root, '');
    const quote = await estimate();
    const fetchImpl = vi.fn();
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'NO_API_KEY' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('makes one request for an approved estimate and returns the 2:1 PNG without the key', async () => {
    const quote = await estimate('2048x1024');
    const fetchImpl = vi.fn(async () => replyWith(pngHeader(2048, 1024)));
    const result = await approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/images/generations');
    expect(init.headers.Authorization).toBe(`Bearer ${KEY}`);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: IMAGE_MODEL, size: '2048x1024', quality: 'medium', output_format: 'png', n: 1 });

    expect(result).toMatchObject({ ok: true, width: 2048, height: 1024, size: '2048x1024' });
    expect(typeof result.pngBase64).toBe('string');
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it('rejects a reply that is not 2:1 and keeps the estimate spent (the request was billed)', async () => {
    const quote = await estimate();
    const fetchImpl = vi.fn(async () => replyWith(pngHeader(1024, 1024)));
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'NOT_PANORAMA' });
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'ALREADY_SPENT' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects a reply that is not a PNG', async () => {
    const quote = await estimate();
    const fetchImpl = vi.fn(async () => replyWith(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])));
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'NOT_PNG' });
  });

  it('refuses a retry when the connection dropped after sending, since it may have been billed', async () => {
    const quote = await estimate();
    const dropped = vi.fn(async () => { throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }); });
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl: dropped,
    })).rejects.toMatchObject({ code: 'NETWORK' });
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl: dropped,
    })).rejects.toMatchObject({ code: 'SPEND_AMBIGUOUS' });
    expect(dropped).toHaveBeenCalledTimes(1);
  });

  it('keeps the estimate usable when the connection was never made', async () => {
    const quote = await estimate();
    const failing = vi.fn(async () => { throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } }); });
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl: failing,
    })).rejects.toMatchObject({ code: 'NETWORK' });

    const ok = vi.fn(async () => replyWith(pngHeader(2560, 1280)));
    const result = await approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl: ok,
    });
    expect(result).toMatchObject({ width: 2560, height: 1280 });
  });

  it('keeps the estimate spent on a provider error, since the request may have been billed', async () => {
    const quote = await estimate();
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: 'bad key' } }),
    }));
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'AUTH' });
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'ALREADY_SPENT' });
  });

  it('reports a reply with no image', async () => {
    const quote = await estimate();
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }));
    await expect(approveAndGenerateImage({
      projectRoot: root, estimateId: quote.estimateId, confirmSpend: true, fetchImpl,
    })).rejects.toMatchObject({ code: 'NO_IMAGE' });
  });
});
