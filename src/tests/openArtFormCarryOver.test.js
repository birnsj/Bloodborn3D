/**
 * OpenArt form values across Mode changes (mocked API; never spends credits).
 * Image and video models offer different aspect ratios and resolutions, so an image value must
 * not silently become the video request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getOpenArtUiState,
  openArtLoadForm,
  openArtResetSession,
  openArtSetFormValue,
} from '../editor/openart/openArtUiStore.js';

const fetchMock = vi.fn();

const IMAGE_FORM = {
  model: 'nano-banana-2',
  mode: 'text2image',
  media: 'image',
  jsonSchema: {
    type: 'object',
    properties: {
      prompt: { type: 'string' },
      aspectRatio: { type: 'string', enum: ['1:1', '3:4', '16:9'], default: '1:1' },
      resolution: { type: 'string', enum: ['1K', '2K'], default: '1K' },
    },
  },
};

const VIDEO_FORM = {
  model: 'kling-v3',
  mode: 'text2video',
  media: 'video',
  jsonSchema: {
    type: 'object',
    properties: {
      prompt: { type: 'string' },
      aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], default: '16:9' },
      resolution: { type: 'string', enum: ['720p', '1080p'], default: '720p' },
      duration: { type: 'integer', default: 5 },
    },
  },
};

function jsonResponse(data) {
  return { ok: true, status: 200, json: async () => data };
}

beforeEach(() => {
  openArtResetSession();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const u = String(url);
    if (u.includes('mode=text2video')) return jsonResponse({ ok: true, form: VIDEO_FORM });
    return jsonResponse({ ok: true, form: IMAGE_FORM });
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  openArtResetSession();
});

describe('OpenArt form values across Mode changes', () => {
  it('does not carry an image aspect ratio into a video mode that does not offer it', async () => {
    await openArtLoadForm('nano-banana-2', 'text2image');
    openArtSetFormValue('aspectRatio', '3:4');
    expect(getOpenArtUiState().formValues.aspectRatio).toBe('3:4');

    await openArtLoadForm('kling-v3', 'text2video');
    const values = getOpenArtUiState().formValues;
    expect(values.aspectRatio).toBe('16:9');
    expect(values.resolution).toBe('720p');
    expect(values.duration).toBe(5);
  });

  it('keeps an image value when another image model still lists it', async () => {
    await openArtLoadForm('nano-banana-2', 'text2image');
    openArtSetFormValue('aspectRatio', '3:4');
    await openArtLoadForm('nano-banana-2', 'text2image');
    expect(getOpenArtUiState().formValues.aspectRatio).toBe('3:4');
  });

  it('keeps a same-media value that the new schema still lists', async () => {
    await openArtLoadForm('kling-v3', 'text2video');
    openArtSetFormValue('aspectRatio', '9:16');
    await openArtLoadForm('kling-v3', 'text2video');
    expect(getOpenArtUiState().formValues.aspectRatio).toBe('9:16');
  });
});
