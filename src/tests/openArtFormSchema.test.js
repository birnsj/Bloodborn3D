/**
 * OpenArt model form schemas: oneOf flattening, per-model video choices, and the video argv rules.
 * Pure tests (no CLI, no network, no credits).
 */
import { describe, expect, it } from 'vitest';
import {
  flattenFormProperties,
  schemaEnum,
  sendableVideoChoices,
} from '../providers/openart/openArtFormSchema.js';
import {
  assertResolution,
  buildGenerateVideoArgv,
} from '../dev/openart/openArtCli.js';
import { resolveGenerationPixelSize } from '../editor/aiAssets/generationFrame.js';

// Shape copied from `openart model form kling-v3 text2video --json` (variant 0 / variant 1).
const KLING_SCHEMA = {
  oneOf: [
    {
      type: 'object',
      properties: {
        resolution: { default: 'std', type: 'string', enum: ['std', 'pro', '4k'] },
        aspectRatio: { default: '16:9', type: 'string', enum: ['16:9', '9:16', '1:1'] },
        duration: { default: 5, type: 'integer', minimum: 3, maximum: 15 },
        multiShot: { default: false, type: 'boolean', const: false },
        prompt: { type: 'string' },
      },
    },
    {
      type: 'object',
      properties: {
        resolution: { default: 'std', type: 'string', enum: ['std', 'pro', '4k'] },
        aspectRatio: { default: '16:9', type: 'string', enum: ['16:9', '9:16', '1:1'] },
        multiShot: { default: true, type: 'boolean', const: true },
        multiPrompt: { type: 'array' },
      },
    },
  ],
};

// Gemini Omni: aspect ratio only, no resolution field.
const GEMINI_SCHEMA = {
  type: 'object',
  properties: {
    prompt: { type: 'string' },
    aspectRatio: { default: '16:9', type: 'string', enum: ['16:9', '9:16'] },
  },
};

describe('OpenArt form schema flattening', () => {
  it('exposes fields inside oneOf variants, keeping the first variant default', () => {
    const props = flattenFormProperties(KLING_SCHEMA);
    expect(Object.keys(props)).toEqual(expect.arrayContaining([
      'resolution', 'aspectRatio', 'duration', 'multiShot', 'prompt', 'multiPrompt',
    ]));
    expect(props.multiShot.const).toBe(false);
    expect(props.resolution.default).toBe('std');
    expect(schemaEnum(props, 'aspectRatio')).toEqual(['16:9', '9:16', '1:1']);
  });

  it('reads a plain properties schema unchanged', () => {
    const props = flattenFormProperties(GEMINI_SCHEMA);
    expect(Object.keys(props)).toEqual(['prompt', 'aspectRatio']);
    expect(flattenFormProperties(undefined)).toEqual({});
  });
});

describe('OpenArt per-model video choices', () => {
  it('sends a Kling named tier the model lists (std is not an image size)', () => {
    const props = flattenFormProperties(KLING_SCHEMA);
    expect(sendableVideoChoices(props, { aspectRatio: '16:9', resolution: 'std', duration: 5 }))
      .toEqual({ aspectRatio: '16:9', resolution: 'std', duration: 5 });
  });

  it('refuses a value the model does not list, before any paid call', () => {
    const props = flattenFormProperties(KLING_SCHEMA);
    expect(() => sendableVideoChoices(props, { aspectRatio: '16:9', resolution: '720p' }))
      .toThrow(/does not offer resolution/);
    try {
      sendableVideoChoices(props, { aspectRatio: '4:3', resolution: 'std' });
    } catch (err) {
      expect(err.code).toBe('INVALID_ASPECT');
    }
  });

  it('does not send a field the model does not declare (Gemini has no resolution)', () => {
    const props = flattenFormProperties(GEMINI_SCHEMA);
    expect(sendableVideoChoices(props, { aspectRatio: '9:16', resolution: '720p', duration: 5 }))
      .toEqual({ aspectRatio: '9:16', resolution: null, duration: null });
  });

  it('treats a missing choice as not sent', () => {
    const props = flattenFormProperties(KLING_SCHEMA);
    expect(sendableVideoChoices(props, { aspectRatio: null, resolution: '' }))
      .toEqual({ aspectRatio: null, resolution: null });
  });
});

describe('OpenArt video argv safety after schema checks', () => {
  it('passes a Kling named tier to the CLI as a flag', () => {
    const argv = buildGenerateVideoArgv({
      prompt: 'a door opens', modelId: 'kling-v3', aspectRatio: '16:9', resolution: 'std',
    });
    expect(argv).toEqual(expect.arrayContaining(['--aspect-ratio', '16:9', '--resolution', 'std']));
  });

  it('still refuses unsafe tokens for video (no spaces, no shell characters)', () => {
    expect(() => assertResolution('std pro', 'text2video')).toThrow(/Unsupported resolution/);
    expect(() => assertResolution('a;rm', 'text2video')).toThrow(/Unsupported resolution/);
  });

  it('keeps the fixed image lists for image modes', () => {
    expect(() => assertResolution('std', 'text2image')).toThrow(/Unsupported resolution/);
    expect(() => assertResolution('1K', 'text2image')).not.toThrow();
  });
});

describe('OpenArt video frame preview sizes', () => {
  it('shows the aspect shape, not a made-up pixel size, for a named video tier', () => {
    expect(resolveGenerationPixelSize({ aspectRatio: '16:9', resolution: 'std', media: 'video' }))
      .toMatchObject({ source: 'unknown', aspectLabel: '16:9', resolution: 'std' });
  });

  it('does not use the image table for a video 4K tier', () => {
    expect(resolveGenerationPixelSize({ aspectRatio: '16:9', resolution: '4K', media: 'video' }))
      .toMatchObject({ source: 'unknown' });
  });

  it('keeps image sizes unchanged', () => {
    expect(resolveGenerationPixelSize({ aspectRatio: '16:9', resolution: '4K' }))
      .toMatchObject({ width: 5504, height: 3072, source: 'table' });
  });
});
