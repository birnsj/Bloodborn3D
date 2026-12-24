import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  OPENART_PARTICLE_DEFAULTS,
  buildParticleOpenArtPrompt,
  isUsableOpenArtFlipbookSheet,
  normalizeOpenArtFlipbookSheet,
  normalizeOpenArtGenerationSliders,
  openArtFlipbookTemplate,
  planParticleOpenArtJobs,
  planParticleOpenArtRefine,
  playbackOpenArtSheetForImage,
  readImageDimensions,
  scaleOpenArtEmitterStills,
  scaleOpenArtFlipbookGrid,
} from '../particles/particleOpenArtJobs.js';
import {
  assembleOpenArtParticleDefinition,
  emitterIsFlipbook,
} from '../particles/particleOpenArtAssemble.js';
import {
  estimateParticleOpenArtJobs,
  estimateParticleOpenArtRefine,
  loadParticleOpenArtCatalog,
  loadParticleOpenArtModelForm,
  runParticleOpenArtGenerate,
  texturesFromParticleOpenArtImport,
} from '../editor/particles/particleOpenArtGenerate.js';
import { openArtDraftSheetPreviewUrl } from '../editor/particles/particleOpenArtPreview.js';
import {
  PARTICLE_OPENART_LATEST_KEY,
  clearLatestParticleOpenArt,
  draftFromOpenArtParticleTexture,
  fitLatestParticleOpenArtToImage,
  fitLatestParticleOpenArtToRegistry,
  newestOpenArtParticleTexture,
  readLatestParticleOpenArt,
  resolveLatestParticleOpenArt,
  shouldRestoreLatestParticleOpenArt,
  writeLatestParticleOpenArt,
} from '../editor/particles/particleOpenArtLatest.js';
import { createParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

function pngHeader(width, height) {
  const buf = Buffer.alloc(24);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function mockClient({
  sheetSize = { width: 1024, height: 1024 },
  credits = 12,
} = {}) {
  let nextId = 1;
  const calls = {
    estimate: [],
    generate: [],
    wait: [],
    download: [],
    importStaging: [],
    patchMeta: [],
    replaceTexture: [],
  };
  return {
    calls,
    fetchStatus: async () => ({ ok: true, account: { credits: 100 } }),
    fetchModels: async () => ({
      models: [
        {
          id: 'nano-banana-2',
          displayName: 'Nano Banana 2',
          modes: { image: [{ mode: 'text2image' }] },
        },
        {
          id: 'other-image',
          displayName: 'Other Image',
          modes: { image: [{ mode: 'text2image' }] },
        },
        {
          id: 'tier-image',
          displayName: 'Tier Image',
          modes: { image: [{ mode: 'text2image' }] },
        },
        {
          id: 'video-only',
          displayName: 'Video',
          modes: { video: [{ mode: 'text2video' }] },
        },
      ],
    }),
    fetchForm: async (modelId) => ({
      jsonSchema: {
        properties: {
          aspectRatio: {
            enum: modelId === 'other-image' ? ['1:1', '16:9'] : ['1:1', '4:3'],
          },
          ...(modelId === 'tier-image'
            ? { resolutionTier: { enum: ['1k', '2k', '4k'] } }
            : {
              resolution: {
                enum: modelId === 'other-image' ? ['1K', '2K'] : ['1K'],
              },
            }),
        },
      },
    }),
    estimate: async (payload) => {
      calls.estimate.push(payload);
      return { estimateId: `est_${calls.estimate.length}`, totalCredits: credits };
    },
    generate: async (payload) => {
      calls.generate.push(payload);
      if (payload.confirmSpend !== true) {
        const err = new Error('Paid generation requires explicit approval');
        err.code = 'APPROVAL_REQUIRED';
        throw err;
      }
      const n = calls.generate.length;
      return { jobId: `job_${n}`, generationId: `gen_${n}` };
    },
    wait: async (payload) => {
      calls.wait.push(payload);
      return { job: { status: 'completed', jobId: payload.jobId } };
    },
    download: async (payload) => {
      calls.download.push(payload);
      return { staging: { stagingId: `stg_${payload.jobId}` } };
    },
    importStaging: async (payload) => {
      calls.importStaging.push(payload);
      const id = `tex_openart_${nextId}`;
      nextId += 1;
      return {
        texture: { id, path: `Textures/${id}.png` },
        material: payload.createMaterial ? { id: 'mat_should_not' } : null,
        previewUrl: `/assets/Textures/${id}.png`,
      };
    },
    patchMeta: async (id, meta) => {
      calls.patchMeta.push({ id, meta });
      return { ok: true };
    },
    replaceTexture: async (id, file) => {
      calls.replaceTexture.push({ id, file });
      return { ok: true };
    },
    readTextureBytes: async () => pngHeader(sheetSize.width, sheetSize.height),
    uploadReference: async (file) => {
      calls.uploadReference = calls.uploadReference || [];
      calls.uploadReference.push({ name: file?.name || '', size: file?.size || 0 });
      return { absolutePath: 'C:/staging/particle-refine.png' };
    },
  };
}

describe('particle OpenArt jobs', () => {
  it('plans one sprite job or one flipbook job, with shared model settings', () => {
    const sprite = planParticleOpenArtJobs({
      hint: 'red fire',
      includeEmitters: true,
      includeFlipbooks: false,
    });
    expect(sprite.error).toBeNull();
    expect(sprite.jobs).toHaveLength(1);
    expect(sprite.jobs[0]).toMatchObject({
      kind: 'sprite',
      mode: 'text2image',
      modelId: OPENART_PARTICLE_DEFAULTS.modelId,
      aspectRatio: '1:1',
      resolution: '1K',
    });
    expect(sprite.jobs[0].prompt).toContain('red fire');
    expect(sprite.jobs[0].prompt).toContain('Fill the page with random versions of the described sprite.');
    expect(sprite.jobs[0].prompt).toContain('Make a lot of variations. Every cell is a different still of the same sprite, not a frame of an animation.');
    expect(sprite.jobs[0].prompt).toContain('Exact 4x4 grid, 16 stills');
    expect(sprite.jobs[0].prompt).toContain('This is not an animation flipbook.');
    expect(sprite.jobs[0].prompt).toContain('Transparent background only');
    expect(sprite.jobs[0].prompt).toContain('Do not paint a checkerboard');
    expect(sprite.jobs[0].prompt).not.toContain('solid black background');
    expect(sprite.jobs[0].prompt).not.toContain('Continuous spray of this sprite.');
    expect(sprite.jobs[0].prompt).not.toContain('Single burst of this sprite.');
    expect(sprite.jobs[0]).toMatchObject({ columns: 4, rows: 4, frameCount: 16, fps: 0 });

    const sheet = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      modelId: 'other-image',
      aspectRatio: '16:9',
      resolution: '2K',
    });
    expect(sheet.jobs).toHaveLength(1);
    expect(sheet.jobs[0].kind).toBe('flipbook');
    expect(sheet.jobs[0].modelId).toBe('other-image');
    expect(sheet.jobs[0].aspectRatio).toBe('16:9');
    expect(sheet.jobs[0].resolution).toBe('2K');
    expect(sheet.jobs[0].prompt).toContain('Exact 8x8 grid, 64 frames');
    expect(sheet.jobs[0]).toMatchObject({ columns: 8, rows: 8, frameCount: 64, fps: 12 });
    expect(sheet.jobs[0].prompt).toContain('left to right then top to bottom');
    expect(sheet.jobs[0].prompt).toContain('Do not paint a checkerboard');
    expect(sheet.jobs[0].prompt).toContain('No labels, gutters');
    expect(sheet.jobs[0].prompt).toContain('The motion is wild');
    expect(sheet.jobs[0].prompt.split('Draw the effect at a medium size').length - 1).toBe(1);
    expect(sheet.jobs[0].prompt).toContain('Do not keep the same outline.');
    expect(sheet.jobs[0].prompt).toContain('Fill every used cell.');
    expect(sheet.jobs[0].prompt).not.toContain('consistent scale across every frame');

    expect(planParticleOpenArtJobs({
      hint: 'ember burst',
      includeEmitters: true,
      includeFlipbooks: true,
    }).error).toBe('Choose Emitter or Flipbook.');
  });

  it('puts Flipbook Loop checkbox language into the OpenArt prompt', () => {
    const stills = planParticleOpenArtJobs({
      hint: 'campfire',
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: false,
    });
    expect(stills.jobs[0].prompt).not.toContain('Continuous spray of this sprite.');
    expect(stills.jobs[0].prompt).not.toContain('Single burst of this sprite.');

    const loopingSheet = planParticleOpenArtJobs({
      hint: 'campfire',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookLoop: true,
    });
    expect(loopingSheet.jobs[0].prompt).toContain('Looping animation of one continuous effect, not separate pictures.');
    expect(loopingSheet.jobs[0].prompt).toContain('the shape breaks apart and reforms');
    expect(loopingSheet.jobs[0].prompt).toContain('Same subject and placement in every cell');
    expect(loopingSheet.jobs[0].prompt).not.toContain('tongues break apart');
    expect(loopingSheet.jobs[0].prompt).not.toContain('Same subject and base');
    expect(loopingSheet.jobs[0].prompt).toContain('Neighboring frames must look obviously different.');

    const once = planParticleOpenArtJobs({
      hint: 'explosion',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookLoop: false,
    });
    expect(once.jobs[0].prompt).toContain('One-shot animation of one continuous effect, not separate pictures.');
    expect(once.jobs[0].prompt).toContain('The effect starts, builds to a peak, then fades.');
    expect(once.jobs[0].prompt).not.toContain('Seamless looping animation');
  });

  it('adds greyscale language to the OpenArt prompt when that box is on', () => {
    const colour = planParticleOpenArtJobs({
      hint: 'red fire',
      includeEmitters: true,
      includeFlipbooks: false,
    });
    expect(colour.jobs[0].prompt).not.toContain('Greyscale only');

    const sprite = planParticleOpenArtJobs({
      hint: 'red fire',
      includeEmitters: true,
      includeFlipbooks: false,
      blackAndWhite: true,
    });
    expect(sprite.jobs[0].prompt).toContain('Greyscale only. White and grey artwork, no colour.');

    const sheet = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      blackAndWhite: true,
    });
    expect(sheet.jobs[0].prompt).toContain('Greyscale only. White and grey artwork, no colour.');
  });

  it('writes Chaos and Size slider language into the OpenArt prompt', () => {
    const calm = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      chaos: 10,
      size: 10,
    });
    expect(calm.jobs[0].prompt).toContain('The motion is calm');
    expect(calm.jobs[0].prompt).toContain('Draw the effect small in each cell');
    expect(calm.jobs[0].prompt).not.toContain('The motion is chaotic');
    expect(calm.jobs[0].prompt).not.toContain('The motion is wild');
    expect(calm.jobs[0].prompt).not.toContain('chaotic flicker and a clearly different silhouette');

    const chaotic = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      chaos: 120,
      size: 90,
    });
    expect(chaotic.jobs[0].prompt).toContain('The motion is chaotic');
    expect(chaotic.jobs[0].prompt).not.toContain('The motion is wild');

    const wild = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      chaos: 200,
      size: 90,
    });
    expect(wild.jobs[0].prompt).toContain('The motion is wild');
    expect(wild.jobs[0].prompt).toContain('Draw the effect large in each cell');
    expect(normalizeOpenArtGenerationSliders({ chaos: 250 }).chaos).toBe(200);

    const stills = planParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      chaos: 10,
      size: 90,
    });
    expect(stills.jobs[0].prompt).toContain('only a slight variation');
    expect(stills.jobs[0].prompt).toContain('Draw the effect large in each cell');

    const refined = planParticleOpenArtRefine({
      refinePrompt: 'brighter core',
      kind: 'flipbook',
      chaos: 10,
      size: 10,
    });
    expect(refined.jobs[0].prompt).toContain('The motion is calm');
    expect(refined.jobs[0].prompt).toContain('Draw the effect small in each cell');
  });

  it('adds Style language to the OpenArt prompt and keeps Game VFX as the default look', () => {
    const current = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
    });
    expect(current.jobs[0].prompt).toContain('Game VFX flipbook sprite sheet.');
    expect(current.jobs[0].prompt).not.toContain('Pixel art style');
    expect(current.jobs[0].prompt).not.toContain('Realistic style');

    const pixel = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      style: 'pixel',
    });
    expect(pixel.jobs[0].prompt).toContain(
      'Pixel art style. Chunky pixels, hard edges, limited palette, no smooth photographic shading.',
    );

    const realistic = planParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      style: 'realistic',
    });
    expect(realistic.jobs[0].prompt).toContain(
      'Realistic style. Natural texture, photographic lighting, no cartoon outlines.',
    );

    const painted = planParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      style: 'painted',
    });
    expect(painted.jobs[0].prompt).toContain(
      'Painted illustration style. Visible brushwork and illustrated lighting.',
    );

    const cartoon = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      style: 'cartoon',
    });
    expect(cartoon.jobs[0].prompt).toContain(
      'Cartoon stylized style. Bold shapes, clean outlines, simplified shading.',
    );

    const unknown = planParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      style: 'oil-paint',
    });
    expect(unknown.jobs[0].prompt).not.toContain('Pixel art style');
    expect(unknown.jobs[0].prompt).not.toContain('oil-paint');

    const refined = planParticleOpenArtRefine({
      refinePrompt: 'brighter core',
      kind: 'flipbook',
      style: 'pixel',
    });
    expect(refined.jobs[0].prompt).toContain('Pixel art style.');
  });

  it('refuses a blank hint or neither checkbox', () => {
    expect(planParticleOpenArtJobs({ hint: '  ', includeEmitters: true }).error)
      .toBe('Enter a hint for OpenArt.');
    expect(planParticleOpenArtJobs({
      hint: 'smoke',
      includeEmitters: false,
      includeFlipbooks: false,
    }).error).toBe('Check Emitter or Flipbook.');
  });

  it('accepts a sheet size that divides by the requested grid and reads PNG dimensions', () => {
    expect(isUsableOpenArtFlipbookSheet(1024, 1024)).toBe(true);
    expect(isUsableOpenArtFlipbookSheet(1024, 512)).toBe(true);
    expect(isUsableOpenArtFlipbookSheet(1023, 1023)).toBe(false);
    expect(isUsableOpenArtFlipbookSheet(1024, 1024, 5, 5)).toBe(false);
    expect(isUsableOpenArtFlipbookSheet(1000, 800, 5, 4)).toBe(true);
    expect(readImageDimensions(pngHeader(1024, 1024))).toEqual({ width: 1024, height: 1024 });
    expect(buildParticleOpenArtPrompt('spark', 'sprite')).toContain('spark');
  });

  it('puts the requested cols / rows into the flipbook prompt and job', () => {
    expect(normalizeOpenArtFlipbookSheet({ columns: 4, rows: 4, fps: 15 })).toEqual({
      columns: 4,
      rows: 4,
      frameCount: 16,
      fps: 15,
    });
    expect(normalizeOpenArtFlipbookSheet({
      columns: 16,
      rows: 16,
      fps: 12,
      frameCount: 64,
    })).toMatchObject({
      columns: 16,
      rows: 16,
      frameCount: 64,
      fps: 12,
    });
    const sheet = planParticleOpenArtJobs({
      hint: 'explosion',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookColumns: 4,
      flipbookRows: 4,
      flipbookFps: 15,
    });
    expect(sheet.jobs[0].prompt).toContain('Exact 4x4 grid, 16 frames');
    expect(sheet.jobs[0]).toMatchObject({ columns: 4, rows: 4, frameCount: 16, fps: 15 });
  });

  it('builds a template size that divides into the requested grid', () => {
    expect(openArtFlipbookTemplate({
      width: 1024,
      height: 1024,
      columns: 8,
      rows: 8,
    })).toMatchObject({
      width: 1024,
      height: 1024,
      cellWidth: 128,
      cellHeight: 128,
      divides: true,
    });
    expect(openArtFlipbookTemplate({
      width: 1024,
      height: 1024,
      columns: 5,
      rows: 5,
    })).toMatchObject({
      width: 1025,
      height: 1025,
      cellWidth: 205,
      cellHeight: 205,
      divides: false,
    });
    expect(openArtFlipbookTemplate({
      width: 1376,
      height: 768,
      columns: 8,
      rows: 8,
    })).toMatchObject({
      width: 1376,
      height: 768,
      cellWidth: 172,
      cellHeight: 96,
      divides: true,
    });
    const sheet = planParticleOpenArtJobs({
      hint: 'explosion',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookColumns: 8,
      flipbookRows: 8,
      flipbookSheetWidth: 1024,
      flipbookSheetHeight: 1024,
    });
    expect(sheet.jobs[0].prompt).toContain('Sheet size 1024x1024 pixels');
    expect(sheet.jobs[0].prompt).toContain('Each cell 128x128 pixels');
    expect(sheet.jobs[0]).toMatchObject({ sheetWidth: 1024, sheetHeight: 1024, cellWidth: 128, cellHeight: 128 });
  });

  it('adds cells on a larger image from the 1K cols / rows / fps settings', () => {
    expect(scaleOpenArtFlipbookGrid({
      columns: 8,
      rows: 8,
      fps: 12,
      width: 2048,
      height: 2048,
      baseWidth: 1024,
      baseHeight: 1024,
    })).toEqual({
      columns: 16,
      rows: 16,
      frameCount: 64,
      fps: 12,
    });
    const sheet = planParticleOpenArtJobs({
      hint: 'explosion',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookColumns: 8,
      flipbookRows: 8,
      flipbookFps: 12,
      flipbookSheetWidth: 2048,
      flipbookSheetHeight: 2048,
      flipbookBaseWidth: 1024,
      flipbookBaseHeight: 1024,
    });
    expect(sheet.jobs[0].prompt).toContain('Exact 16x16 grid, 64 frames');
    expect(sheet.jobs[0].prompt).toContain('Leave unused cells empty and transparent.');
    expect(sheet.jobs[0].prompt).toContain('Each cell 128x128 pixels');
    expect(sheet.jobs[0]).toMatchObject({
      columns: 16,
      rows: 16,
      frameCount: 64,
      fps: 12,
      sheetWidth: 2048,
      sheetHeight: 2048,
      cellWidth: 128,
      cellHeight: 128,
    });
  });
});

describe('particle OpenArt assemble', () => {
  const draft = createParticleSystemDefinition({
    id: 'fx_keep',
    name: 'My Draft',
    createdAt: 11,
  });

  it('keeps the draft id and builds a spray emitter from the imported sprite', () => {
    const def = assembleOpenArtParticleDefinition({
      draft,
      hint: 'blue spark',
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: true,
      emitterColor: '#3366ff',
      emitterColorRandom: false,
      spriteTextureId: 'tex_sprite',
      spriteSheet: { columns: 4, rows: 4, frameCount: 16, fps: 0 },
    });
    expect(def.id).toBe('fx_keep');
    expect(def.name).toBe('My Draft');
    expect(def.emitters).toHaveLength(1);
    expect(def.emitters[0].textureAssetId).toBe('tex_sprite');
    expect(def.emitters[0].blending).toBe('additive');
    expect(def.emitters[0].duration).toBe(0);
    expect(def.emitters[0].colorOverLife[0].value).toBe('#3366ff');
    expect(def.emitters[0].flipbook).toMatchObject({ columns: 4, rows: 4, frameCount: 16, fps: 0 });
    expect(emitterIsFlipbook(def.emitters[0])).toBe(false);
  });

  it('builds a stationary Fire Ball flipbook when Loop is off', () => {
    const def = assembleOpenArtParticleDefinition({
      draft,
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookLoop: false,
      flipbookColor: '#ff8800',
      flipbookColorRandom: false,
      flipbookTextureId: 'tex_sheet',
      flipbookColumns: 4,
      flipbookRows: 4,
      flipbookFps: 15,
    });
    expect(def.id).toBe('fx_keep');
    expect(def.emitters).toHaveLength(1);
    const sheet = def.emitters[0];
    expect(sheet.maxParticles).toBe(1);
    expect(sheet.speedMin).toBe(0);
    expect(sheet.speedMax).toBe(0);
    expect(sheet.gravity).toBe(0);
    expect(sheet.spread).toBe(0);
    expect(sheet.blending).toBe('additive');
    expect(sheet.textureAssetId).toBe('tex_sheet');
    expect(sheet.flipbook).toMatchObject({
      columns: 4,
      rows: 4,
      frameCount: 16,
      fps: 15,
      loop: false,
    });
    expect(sheet.colorOverLife[0].value).toBe('#ff8800');
    expect(emitterIsFlipbook(sheet)).toBe(true);
  });
});

describe('particle OpenArt spend and import', () => {
  it('loads text-to-image models and reloads aspect/resolution when the model changes', async () => {
    const client = mockClient();
    const catalog = await loadParticleOpenArtCatalog({ client });
    expect(catalog.ok).toBe(true);
    expect(catalog.models.map((m) => m.id)).toEqual(['nano-banana-2', 'other-image', 'tier-image']);
    expect(catalog.modelId).toBe('nano-banana-2');
    expect(catalog.aspectRatios).toEqual(['1:1', '4:3']);
    expect(catalog.resolutions).toEqual(['1K']);
    expect(catalog.resolutionField).toBe('resolution');

    const next = await loadParticleOpenArtModelForm({
      client,
      modelId: 'other-image',
      aspectRatio: '1:1',
      resolution: '1K',
    });
    expect(next.aspectRatios).toEqual(['1:1', '16:9']);
    expect(next.resolutions).toEqual(['1K', '2K']);

    const tiered = await loadParticleOpenArtModelForm({
      client,
      modelId: 'tier-image',
      aspectRatio: '1:1',
      resolution: '2K',
    });
    expect(tiered.resolutionField).toBe('resolutionTier');
    expect(tiered.resolutions).toEqual(['1k', '2k', '4k']);
    expect(tiered.resolution).toBe('2k');
  });

  it('sizes a lowercase k flipbook from the image table and sends resolutionTier', async () => {
    const client = mockClient();
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'ember burst',
      includeEmitters: false,
      includeFlipbooks: true,
      modelId: 'tier-image',
      aspectRatio: '1:1',
      resolution: '2k',
      resolutionField: 'resolutionTier',
      flipbookColumns: 8,
      flipbookRows: 8,
      client,
    });
    expect(estimated.estimates[0].prompt).toContain('Exact 16x16 grid, 64 frames');
    expect(estimated.estimates[0].prompt).toContain('Leave unused cells empty and transparent.');
    expect(estimated.estimates[0].prompt).toContain('Sheet size 2048x2048 pixels');
    expect(estimated.estimates[0].prompt).toContain('Each cell 128x128 pixels');
    expect(estimated.estimates[0]).toMatchObject({
      columns: 16,
      rows: 16,
      frameCount: 64,
      sheetWidth: 2048,
      sheetHeight: 2048,
      cellWidth: 128,
      cellHeight: 128,
    });
    expect(client.calls.estimate[0].formValues).toEqual({
      aspectRatio: '1:1',
      resolutionTier: '2k',
    });
    expect(client.calls.generate).toHaveLength(0);
  });

  it('estimates one Emitter stills job without generating', async () => {
    const client = mockClient({ credits: 7 });
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'ember burst',
      includeEmitters: true,
      includeFlipbooks: false,
      modelId: 'nano-banana-2',
      aspectRatio: '1:1',
      resolution: '1K',
      client,
    });
    expect(client.calls.estimate).toHaveLength(1);
    expect(client.calls.generate).toHaveLength(0);
    expect(estimated.totalCredits).toBe(7);
    expect(estimated.estimates[0].prompt).toContain('Fill the page with random versions of the described sprite.');
    expect(estimated.estimates[0].prompt).toContain('Exact 4x4 grid, 16 stills');
    expect(estimated.estimates[0].prompt).toContain('Sheet size 1024x1024 pixels');
    expect(estimated.estimates[0]).toMatchObject({
      columns: 4,
      rows: 4,
      frameCount: 16,
      fps: 0,
      sheetWidth: 1024,
      sheetHeight: 1024,
    });
    expect(estimated.estimates[0].modelId).toBe('nano-banana-2');
    expect(estimated.estimates[0].aspectRatio).toBe('1:1');
    expect(estimated.estimates[0].resolution).toBe('1K');
  });

  it('adds Emitter stills cells on a larger image and uses every cell', () => {
    expect(scaleOpenArtEmitterStills({
      width: 2048,
      height: 2048,
      baseWidth: 1024,
      baseHeight: 1024,
    })).toEqual({
      columns: 8,
      rows: 8,
      frameCount: 64,
      fps: 0,
    });
    const sheet = planParticleOpenArtJobs({
      hint: 'ember burst',
      includeEmitters: true,
      includeFlipbooks: false,
      flipbookSheetWidth: 2048,
      flipbookSheetHeight: 2048,
      flipbookBaseWidth: 1024,
      flipbookBaseHeight: 1024,
    });
    expect(sheet.jobs[0].prompt).toContain('Exact 8x8 grid, 64 stills');
    expect(sheet.jobs[0].prompt).not.toContain('Leave unused cells empty and transparent.');
    expect(sheet.jobs[0]).toMatchObject({
      columns: 8,
      rows: 8,
      frameCount: 64,
      fps: 0,
      sheetWidth: 2048,
      sheetHeight: 2048,
      cellWidth: 256,
      cellHeight: 256,
    });
  });

  it('refuses generate without confirmSpend or a prior estimate', async () => {
    const client = mockClient();
    await expect(runParticleOpenArtGenerate({
      estimates: [{ kind: 'sprite', estimate: { estimateId: 'est_1' } }],
      confirmSpend: false,
      client,
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
    expect(client.calls.generate).toHaveLength(0);

    await expect(runParticleOpenArtGenerate({
      estimates: [],
      confirmSpend: true,
      client,
    })).rejects.toMatchObject({ code: 'ESTIMATE_REQUIRED' });
  });

  it('imports textures without a material and writes the requested sheet record', async () => {
    const client = mockClient();
    const spriteEstimate = await estimateParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      client,
    });
    const spriteResult = await runParticleOpenArtGenerate({
      estimates: spriteEstimate.estimates,
      confirmSpend: true,
      hint: 'spark',
      client,
    });
    expect(spriteResult.ok).toBe(true);
    expect(spriteResult.assemble).toBe(true);
    expect(client.calls.generate).toHaveLength(1);
    expect(client.calls.generate[0].confirmSpend).toBe(true);
    expect(client.calls.importStaging).toHaveLength(1);
    expect(client.calls.importStaging[0].createMaterial).toBe(false);
    expect(client.calls.importStaging[0].tags).toEqual(['openart', 'particle', 'generated']);
    expect(client.calls.importStaging[0].textureName).toContain('OpenArt emitter stills');
    expect(client.calls.patchMeta).toHaveLength(1);
    expect(client.calls.replaceTexture).toHaveLength(0);
    expect(client.calls.patchMeta[0].meta.spriteSheet).toEqual({
      columns: 4,
      rows: 4,
      frameCount: 16,
      fps: 0,
    });

    const sheetClient = mockClient();
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookColumns: 4,
      flipbookRows: 4,
      flipbookFps: 15,
      client: sheetClient,
    });
    const result = await runParticleOpenArtGenerate({
      estimates: estimated.estimates,
      confirmSpend: true,
      hint: 'fire ball',
      client: sheetClient,
    });
    expect(result.ok).toBe(true);
    expect(result.assemble).toBe(true);
    expect(sheetClient.calls.generate).toHaveLength(1);
    expect(sheetClient.calls.importStaging[0].tags).toEqual(['openart', 'particle', 'flipbook', 'generated']);
    expect(sheetClient.calls.patchMeta).toHaveLength(1);
    expect(sheetClient.calls.patchMeta[0].meta.spriteSheet).toEqual({
      columns: 4,
      rows: 4,
      frameCount: 16,
    });

    const returnedOneK = mockClient({ sheetSize: { width: 1024, height: 1024 } });
    const scaled = await estimateParticleOpenArtJobs({
      hint: 'blue flame',
      includeEmitters: false,
      includeFlipbooks: true,
      resolution: '2K',
      flipbookColumns: 8,
      flipbookRows: 8,
      client: returnedOneK,
    });
    expect(scaled.estimates[0]).toMatchObject({ columns: 16, rows: 16, frameCount: 64 });
    const fittedImport = await runParticleOpenArtGenerate({
      estimates: scaled.estimates,
      confirmSpend: true,
      hint: 'blue flame',
      client: returnedOneK,
    });
    expect(fittedImport.assemble).toBe(true);
    expect(returnedOneK.calls.patchMeta[0].meta.spriteSheet).toEqual({
      columns: 8,
      rows: 8,
      frameCount: 64,
    });
    const ids = texturesFromParticleOpenArtImport(result.imported);
    const spriteIds = texturesFromParticleOpenArtImport(spriteResult.imported);
    const draft = createParticleSystemDefinition({ id: 'fx_keep', name: 'Keep' });
    const spray = assembleOpenArtParticleDefinition({
      draft,
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      spriteTextureId: spriteIds.spriteTextureId,
      spriteSheet: spriteResult.imported[0].spriteSheet,
    });
    expect(spray.emitters).toHaveLength(1);
    expect(spray.emitters[0].flipbook).toMatchObject({ columns: 4, rows: 4, frameCount: 16, fps: 0 });
    expect(emitterIsFlipbook(spray.emitters[0])).toBe(false);
    const assembled = assembleOpenArtParticleDefinition({
      draft,
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      flipbookTextureId: ids.flipbookTextureId,
      flipbookColumns: 4,
      flipbookRows: 4,
      flipbookFps: 15,
    });
    expect(assembled.id).toBe('fx_keep');
    expect(assembled.emitters).toHaveLength(1);
    expect(assembled.emitters[0].flipbook.columns).toBe(4);
    expect(assembled.emitters[0].flipbook.fps).toBe(15);
  });

  it('rewrites an imported AI sheet onto transparency', async () => {
    const client = mockClient();
    client.makeSheetTransparent = async () => pngHeader(1024, 1024);
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      client,
    });
    const result = await runParticleOpenArtGenerate({
      estimates: estimated.estimates,
      confirmSpend: true,
      hint: 'spark',
      client,
    });
    expect(result.ok).toBe(true);
    expect(client.calls.replaceTexture).toHaveLength(1);
    expect(client.calls.replaceTexture[0].id).toBe(result.imported[0].textureId);
    expect(client.calls.replaceTexture[0].file).toBeInstanceOf(Blob);
  });

  it('keeps a bad flipbook import and stops before assembling', async () => {
    const client = mockClient({ sheetSize: { width: 1023, height: 1023 } });
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'fire ball',
      includeEmitters: false,
      includeFlipbooks: true,
      client,
    });
    const result = await runParticleOpenArtGenerate({
      estimates: estimated.estimates,
      confirmSpend: true,
      hint: 'fire ball',
      client,
    });
    expect(result.ok).toBe(false);
    expect(result.assemble).toBe(false);
    expect(result.imported[0].textureId).toMatch(/^tex_openart_/);
    expect(client.calls.patchMeta).toHaveLength(0);
  });

  it('does not retry a failed generate', async () => {
    const client = mockClient();
    client.generate = vi.fn(async () => {
      client.calls.generate.push({ confirmSpend: true });
      return { jobId: 'job_fail', generationId: 'gen_fail' };
    });
    client.wait = vi.fn(async () => ({ job: { status: 'failed', error: 'nope' } }));
    const estimated = await estimateParticleOpenArtJobs({
      hint: 'spark',
      includeEmitters: true,
      includeFlipbooks: false,
      client,
    });
    await expect(runParticleOpenArtGenerate({
      estimates: estimated.estimates,
      confirmSpend: true,
      client,
    })).rejects.toMatchObject({ code: 'GENERATION_FAILED' });
    expect(client.generate).toHaveBeenCalledTimes(1);
  });
});

describe('Visual FX OpenArt panel wiring', () => {
  it('keeps Random generate offline and adds a separate OpenArt path', () => {
    const strip = read('../editor/particles/ParticleAiGenerateStrip.jsx');
    expect(strip).toContain('generateRandomParticleEffect');
    expect(strip).toContain('randomizeParticleEffect');
    expect(strip).toContain('Random generate');
    expect(strip).toContain('randomPrompt');
    expect(strip).toContain('openArtPrompt');
    expect(strip).toContain('particle.openArtPrompt');
    expect(strip).toContain('openArtRefinePrompt');
    expect(strip).toContain('particle.openArtRefinePrompt');
    expect(strip).toContain('Refine prompt');
    expect(strip).toContain('estimateParticleOpenArtRefine');
    expect(strip).toContain('writeLatestParticleOpenArt');
    expect(strip).toContain('particle.fxPromptPreset');
    expect(strip).toContain('particle.fxFlipbookPreset');
    expect(strip).toContain('title="Generate"');
    expect(strip).toContain('<span>Emitters</span>');
    expect(strip).toContain('<span>Flipbook</span>');
    const presetAt = strip.indexOf('particle.fxPromptPreset');
    const randomAt = strip.indexOf('bb-particle-ai__group-label">Random generate');
    expect(presetAt).toBeGreaterThan(-1);
    expect(randomAt).toBeGreaterThan(presetAt);
    expect(strip).toContain('Keep colours');
    expect(strip).toContain('Greyscale');
    expect(strip).toContain('particle.openArtBlackAndWhite');
    expect(strip).toContain('particle.openArtStyle');
    expect(strip).toContain('OPENART_PARTICLE_STYLES');
    expect(strip).toContain('style: openArtStyle');
    expect(strip).toContain('particle.openArtChaos');
    expect(strip).toContain('OPENART_CHAOS_MAX');
    expect(strip).toContain('particle.openArtSize');
    expect(strip).toContain('chaos: openArtChaos');
    expect(strip).toContain('size: openArtSize');
    expect(strip).toContain('blackAndWhite: openArtBlackAndWhite');
    expect(strip).toContain('What to generate');
    expect(strip).toContain('bb-particle-ai__openart-note');
    expect(strip).toContain('Set Flipbook cols / rows / fps before Estimate');
    expect(strip).toContain('Emitter fills a 4×4 stills sheet of random sprite variations');
    expect(strip).toContain('openArtKind');
    expect(strip).toContain('OpenArtDrawControls');
    expect(strip).toContain('The Emitters and Flipbook dropdowns set this');
    expect(strip).toContain('particle.openArtFlipbookGrid');
    expect(strip).toContain('Flipbook cols / rows / fps');
    expect(strip).toContain('bb-particle-ai__grid-fields');
    expect(strip).toContain('ParticleOpenArtFlipbookTemplate');
    expect(strip).toContain('flipbookColumns');
    expect(strip).toContain('OPENART_EMITTER_STILLS');
    expect(strip).toContain('kind="emitter"');
    expect(strip).toContain('kind="flipbook"');
    const template = read('../editor/particles/ParticleOpenArtFlipbookTemplate.jsx');
    expect(template).toContain('Flipbook template');
    expect(template).toContain('Sprite sheet template');
    expect(template).toContain('particle.openArtEmitterTemplate');
    expect(template).toContain('openArtFlipbookTemplate');
    expect(template).toContain('scaleOpenArtFlipbookGrid');
    expect(template).toContain('scaleOpenArtEmitterStills');
    expect(strip).toContain('scaleOpenArtFlipbookGrid');
    expect(template).toContain('bb-particle-ai__template-sheet');
    expect(template).toContain('bb-particle-ai__template-cell');
    expect(template).toContain('bb-particle-ai__template-image');
    expect(template).toContain('previewUrl');
    expect(template).toContain('ParticleFlipbookAnimPreview');
    expect(template).toContain('!isEmitter && previewUrl');
    expect(template).toContain('Display controls');
    expect(template).toContain('useState(false)');
    expect(template).toContain('particle.openArtDisplayControls');
    const generateAt = strip.indexOf('OpenArt Generate');
    const previewAt = strip.indexOf('<ParticleOpenArtFlipbookTemplate');
    expect(generateAt).toBeGreaterThan(-1);
    expect(previewAt).toBeGreaterThan(generateAt);
    const anim = read('../editor/particles/ParticleFlipbookAnimPreview.jsx');
    expect(anim).toContain('Flipbook animation preview');
    expect(anim).toContain('spriteSheetCellRect');
    expect(strip).toContain('flipbookPreviewUrl');
    expect(strip).toContain('emitterPreviewUrl');
    expect(strip).toContain('openArtDraftSheetPreviewUrl');
    const preview = read('../editor/particles/particleOpenArtPreview.js');
    expect(preview).toContain("tags?.includes('openart')");
    expect(template).toContain('is-used');
    expect(template).toContain('frameCount');
    expect(template).toContain('used ? i + 1');
    expect(template).toContain('useImageEditView');
    expect(template).toContain('onStagePointerDown');
    expect(template).toContain('cells');
    expect(strip).toContain('particle.openArtEmitterKeepColor');
    expect(strip).toContain('OpenArt Generate');
    expect(strip).toContain('Estimate');
    expect(strip).toContain('estimateParticleOpenArtJobs');
    expect(strip).toContain('runParticleOpenArtGenerate');
    expect(strip).toContain('assembleOpenArtParticleDefinition');
    expect(strip).toContain('confirmSpend: true');
    expect(strip).toContain('Estimate the cost before generating');
    expect(strip).toContain('openArtModelId');
    expect(strip).toContain('openArtAspect');
    expect(strip).toContain('openArtResolution');
    expect(strip).toContain('openArtResolutionField');
    expect(strip).toContain('resolutionField: openArtResolutionField');
    expect(strip).toContain('particle.openArtModel');
    expect(strip).not.toContain('fetchOpenAiStatus');
  });

  it('replaces the emitter dropdown with a visible list and grouped fields', () => {
    const form = read('../editor/particles/ParticleDefinitionForm.jsx');
    expect(form).toContain('bb-particle-emitter-row');
    expect(form).toContain('emitterIsFlipbook');
    expect(form).toContain("flipbook ? 'Flipbook' : 'Spray'");
    expect(form).not.toMatch(/<select[\s\S]*setEmitterId/);
    expect(form).not.toContain('<option key={e.id}');
    expect(form).toContain('Selected emitter');
    expect(form).not.toContain('These fields edit the open particle');
    expect(form).toContain('title="Emitter"');
    expect(form).toContain('title="Emission"');
    expect(form).toContain('title="Shape and motion"');
    expect(form).toContain('title="Look"');
    expect(form).toContain('title="Curves"');
    expect(form).toContain('particle.emissionRate');
    expect(form).toContain('Add');
    expect(form).toContain('Duplicate');
    expect(form).toContain('Remove');
  });

  it('shows a generated OpenArt sheet in the template and leaves sample sprites on the numbered grid', () => {
    const registry = {
      assets: [
        {
          id: 'tex_particle_light_01',
          path: 'Engine Content/Textures/Particles/tex_particle_light_01.png',
          tags: ['particle'],
        },
        {
          id: 'tex_c80c8fd6b18b',
          path: 'Project Content/Textures/tex_c80c8fd6b18b.png',
          tags: ['openart', 'particle', 'flipbook', 'generated'],
          updatedAt: 1797807000000,
        },
        {
          id: 'tex_openart_stills',
          path: 'Project Content/Textures/tex_openart_stills.png',
          tags: ['openart', 'particle', 'generated'],
        },
      ],
    };
    const sample = {
      emitters: [{
        textureAssetId: 'tex_particle_light_01',
        maxParticles: 80,
        speedMax: 1.1,
        flipbook: { columns: 1, rows: 1, fps: 0, frameCount: 1 },
      }],
    };
    const stills = {
      emitters: [{
        textureAssetId: 'tex_openart_stills',
        maxParticles: 80,
        speedMax: 1.1,
        flipbook: { columns: 4, rows: 4, fps: 0, frameCount: 16 },
      }],
    };
    const flipbook = {
      emitters: [{
        textureAssetId: 'tex_c80c8fd6b18b',
        maxParticles: 1,
        speedMax: 0,
        flipbook: { columns: 8, rows: 8, fps: 12, frameCount: 64 },
      }],
    };
    expect(openArtDraftSheetPreviewUrl(registry, sample, 'emitter')).toBeNull();
    expect(openArtDraftSheetPreviewUrl(registry, stills, 'emitter')).toBe(
      '/assets/Project Content/Textures/tex_openart_stills.png',
    );
    expect(openArtDraftSheetPreviewUrl(registry, flipbook, 'flipbook')).toBe(
      '/assets/Project Content/Textures/tex_c80c8fd6b18b.png?v=1797807000000',
    );
    expect(openArtDraftSheetPreviewUrl(registry, sample, 'flipbook')).toBeNull();
  });

  it('applies OpenArt art through the existing undoable draft path and does not save', () => {
    const editor = read('../editor/particles/ParticleEditor.jsx');
    expect(editor).toContain('applyAiDefinition');
    expect(editor).toContain('onApplyDefinition={applyAiDefinition}');
    expect(editor).not.toContain('saveParticle');
    const strip = read('../editor/particles/ParticleAiGenerateStrip.jsx');
    expect(strip).toContain('onApplyDefinition?.(definition)');
    expect(strip).toContain('Save to keep it');
    expect(strip).toContain('previewSheet');
    const draft = read('../editor/particles/useParticleDraft.js');
    expect(draft).toContain('resolveLatestParticleOpenArt');
    const panel = read('../editor/particles/ParticleEditorDockPanel.jsx');
    expect(panel).toContain('readLatestParticleOpenArt');
    expect(panel).toContain('pickedId');
    expect(panel).toContain('resolveParticleEditorAssetId');
    expect(panel).toContain('pickedId, sessionId, latestParticleId');
    const open = read('../editor/particles/useOpenParticleEditor.js');
    expect(open).toContain('readLatestParticleOpenArt');
    expect(open).toContain('getParticleEditorAssetId()');
    const draftSrc = read('../editor/particles/useParticleDraft.js');
    expect(draftSrc).toContain('shouldRestoreLatestParticleOpenArt');
  });
});

function withMemoryStorage(run) {
  const store = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  try {
    return run();
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

describe('Visual FX last OpenArt generate and refine', () => {
  it('plans an image-to-image refine that keeps the current sheet layout', () => {
    expect(planParticleOpenArtRefine({ refinePrompt: '' }).error).toBe(
      'Enter a refine prompt for OpenArt.',
    );
    const planned = planParticleOpenArtRefine({
      refinePrompt: 'more chaos, brighter core',
      kind: 'flipbook',
      columns: 16,
      rows: 16,
      fps: 12,
      frameCount: 64,
      sheetWidth: 2048,
      sheetHeight: 2048,
    });
    expect(planned.error).toBeNull();
    expect(planned.jobs).toHaveLength(1);
    expect(planned.jobs[0]).toMatchObject({
      kind: 'flipbook',
      mode: 'image2image',
      columns: 16,
      rows: 16,
      frameCount: 64,
    });
    expect(planned.jobs[0].prompt).toContain('Refine the attached particle sprite sheet');
    expect(planned.jobs[0].prompt).toContain('more chaos, brighter core');
    expect(planned.jobs[0].prompt).toContain('Exact 16x16 grid, 64 frames');
  });

  it('uploads the current sheet and estimates refine without generating', async () => {
    const client = mockClient({ credits: 9 });
    const estimated = await estimateParticleOpenArtRefine({
      refinePrompt: 'more chaos',
      kind: 'flipbook',
      columns: 16,
      rows: 16,
      fps: 12,
      frameCount: 64,
      previewUrl: '/assets/Project Content/Textures/tex_dc6a6634b066.png',
      client,
    });
    expect(client.calls.uploadReference).toHaveLength(1);
    expect(client.calls.estimate).toHaveLength(1);
    expect(client.calls.estimate[0]).toMatchObject({
      mode: 'image2image',
      imagePaths: ['C:/staging/particle-refine.png'],
    });
    expect(client.calls.generate).toHaveLength(0);
    expect(estimated.totalCredits).toBe(9);
    expect(estimated.estimates[0].prompt).toContain('more chaos');
  });

  it('keeps the last OpenArt particle draft and can recover the newest sheet', () => {
    withMemoryStorage(() => {
      clearLatestParticleOpenArt();
      const draft = createParticleSystemDefinition({ id: 'fx_warm', name: 'Warm Flame' });
      const stored = writeLatestParticleOpenArt({
        particleId: 'fx_warm',
        definition: { ...draft, name: 'Cool blue magical fire' },
        textureId: 'tex_dc6a6634b066',
        kind: 'flipbook',
        prompt: 'blue flame',
      });
      expect(readLatestParticleOpenArt()).toMatchObject({
        particleId: 'fx_warm',
        textureId: 'tex_dc6a6634b066',
      });
      expect(stored.definition.name).toBe('Cool blue magical fire');
      expect(globalThis.localStorage.getItem(PARTICLE_OPENART_LATEST_KEY)).toContain('fx_warm');

      clearLatestParticleOpenArt();
      const registry = {
        assets: [
          {
            id: 'tex_old',
            kind: 'texture',
            name: 'older',
            tags: ['openart', 'particle', 'flipbook'],
            createdAt: 1,
            meta: { spriteSheet: { columns: 8, rows: 8, frameCount: 64 } },
          },
          {
            id: 'tex_dc6a6634b066',
            kind: 'texture',
            name: 'OpenArt flipbook Cool blue magical fire with…',
            tags: ['openart', 'particle', 'flipbook', 'generated'],
            createdAt: 1797807567095,
            meta: { spriteSheet: { columns: 16, rows: 16, frameCount: 64 } },
          },
        ],
      };
      expect(newestOpenArtParticleTexture(registry).id).toBe('tex_dc6a6634b066');
      expect(resolveLatestParticleOpenArt(registry, draft)).toBeNull();
      expect(readLatestParticleOpenArt()).toBeNull();

      const savedOpenArt = {
        ...draft,
        emitters: [{ textureAssetId: 'tex_dc6a6634b066' }],
      };
      const recovered = resolveLatestParticleOpenArt(registry, savedOpenArt);
      expect(recovered.particleId).toBe('fx_warm');
      expect(recovered.textureId).toBe('tex_dc6a6634b066');
      expect(recovered.definition.emitters[0].textureAssetId).toBe('tex_dc6a6634b066');
      expect(recovered.definition.emitters[0].flipbook).toMatchObject({
        columns: 16,
        rows: 16,
        frameCount: 64,
      });
      expect(readLatestParticleOpenArt().textureId).toBe('tex_dc6a6634b066');
    });
  });

  it('does not restore a last OpenArt sheet onto a saved particle that does not own it', () => {
    const fireball = {
      id: 'fx_fireball',
      name: 'fireball',
      emitters: [{ textureAssetId: 'tex_fireball' }],
    };
    const latest = {
      particleId: 'fx_warm',
      textureId: 'tex_campfire',
      definition: { id: 'fx_warm', name: 'Warm Flame', emitters: [{ textureAssetId: 'tex_campfire' }] },
    };
    const registry = {
      assets: [
        { id: 'fx_warm', kind: 'particle', meta: { textureAssetId: 'tex_particle_flame_01' } },
        { id: 'fx_fire', kind: 'particle', meta: { textureAssetId: 'tex_campfire' } },
        { id: 'fx_fireball', kind: 'particle', meta: { textureAssetId: 'tex_fireball' } },
      ],
    };
    expect(shouldRestoreLatestParticleOpenArt(latest, { id: 'fx_warm', emitters: [{ textureAssetId: 'tex_particle_flame_01' }] }, registry)).toBe(false);
    expect(shouldRestoreLatestParticleOpenArt(latest, fireball, registry)).toBe(false);
    expect(shouldRestoreLatestParticleOpenArt({
      ...latest,
      particleId: 'fx_fireball',
      textureId: 'tex_new_sheet',
      definition: { id: 'fx_fireball', emitters: [{ textureAssetId: 'tex_new_sheet' }] },
    }, fireball, registry)).toBe(true);
  });

  it('plays whole frames when a 2K sheet record landed on a 1K picture', async () => {
    expect(playbackOpenArtSheetForImage({
      columns: 16,
      rows: 16,
      frameCount: 64,
      fps: 12,
    }, 1024, 1024)).toMatchObject({ columns: 8, rows: 8, frameCount: 64 });
    expect(playbackOpenArtSheetForImage({
      columns: 16,
      rows: 16,
      frameCount: 64,
      fps: 12,
    }, 2048, 2048)).toMatchObject({ columns: 16, rows: 16, frameCount: 64 });
    expect(playbackOpenArtSheetForImage({
      columns: 8,
      rows: 8,
      frameCount: 64,
      fps: 12,
    }, 1024, 1024)).toMatchObject({ columns: 8, rows: 8, frameCount: 64 });
    expect(playbackOpenArtSheetForImage({
      columns: 16,
      rows: 16,
      frameCount: 256,
      fps: 12,
    }, 1024, 1024)).toMatchObject({ columns: 16, rows: 16, frameCount: 256 });

    const draft = createParticleSystemDefinition({ id: 'fx_warm', name: 'Warm Flame' });
    const texture = {
      id: 'tex_dc6a6634b066',
      kind: 'texture',
      name: 'OpenArt flipbook Cool blue magical fire with…',
      path: 'Project Content/Textures/tex_dc6a6634b066.png',
      tags: ['openart', 'particle', 'flipbook', 'generated'],
      meta: { spriteSheet: { columns: 16, rows: 16, frameCount: 64, fps: 12 } },
    };
    const recovered = draftFromOpenArtParticleTexture(draft, texture, { width: 1024, height: 1024 });
    expect(recovered.emitters[0].flipbook).toMatchObject({
      columns: 8,
      rows: 8,
      frameCount: 64,
    });

    const store = new Map();
    const previousStorage = globalThis.localStorage;
    const previousFetch = globalThis.fetch;
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: (key) => { store.delete(key); },
    };
    globalThis.fetch = async () => ({
      ok: true,
      arrayBuffer: async () => pngHeader(1024, 1024),
    });
    try {
      clearLatestParticleOpenArt();
      writeLatestParticleOpenArt({
        particleId: 'fx_warm',
        definition: {
          ...draft,
          emitters: [{
            ...(draft.emitters?.[0] || {}),
            textureAssetId: texture.id,
            flipbook: { columns: 16, rows: 16, frameCount: 64, fps: 12 },
          }],
        },
        textureId: texture.id,
        kind: 'flipbook',
        prompt: 'blue flame',
      });
      const registry = { assets: [texture] };
      const fromRegistry = fitLatestParticleOpenArtToRegistry(readLatestParticleOpenArt(), registry);
      expect(fromRegistry.definition.emitters[0].flipbook).toMatchObject({
        columns: 16,
        rows: 16,
        frameCount: 64,
      });
      const fitted = await fitLatestParticleOpenArtToImage(fromRegistry, registry);
      expect(fitted.definition.emitters[0].flipbook).toMatchObject({
        columns: 8,
        rows: 8,
        frameCount: 64,
      });
      const corrected = fitLatestParticleOpenArtToRegistry(fitted, {
        assets: [{
          ...texture,
          meta: { spriteSheet: { columns: 8, rows: 8, frameCount: 64 } },
        }],
      });
      expect(corrected.definition.emitters[0].flipbook.columns).toBe(8);
    } finally {
      globalThis.fetch = previousFetch;
      if (previousStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = previousStorage;
    }
  });
});
