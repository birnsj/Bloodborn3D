/**
 * OpenArt video + shot modes — argv, spend gate, Videos/, UI wiring.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { CANONICAL_KIND_ROOTS } from '../assets/assetDiskLayout.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import {
  OpenArtCliError,
  buildGenerateVideoArgv,
  isOpenArtCliSubmittableMode,
  isOpenArtVideoMode,
} from '../dev/openart/openArtCli.js';
import {
  listOpenArtCatalogModes,
  listModesForModel,
  openArtNeedsReference,
} from '../providers/openart/openArtModes.js';
import {
  __testGetEstimate,
  __testSeedEstimate,
  approveAndGenerate,
  clearOpenArtSessionState,
  createEstimate,
} from '../dev/openart/openArtSession.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import { readOpenArtControlsSource } from './helpers/openArtControlsSource.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

describe('OpenArt Videos asset kind', () => {
  it('maps video kind to Videos/ and lists Videos in sample folders', () => {
    expect(folderForKind(ASSET_KINDS.video)).toBe('Project Content/Videos');
    expect(CANONICAL_KIND_ROOTS.video).toBe('Videos');
    expect(CANONICAL_KIND_ROOTS.videos).toBe('Videos');
    expect(ASSET_FOLDERS).toContain('Project Content/Videos');
  });
});

describe('OpenArt mode catalog helpers', () => {
  it('classifies video vs image and CLI-submittable modes', () => {
    expect(isOpenArtVideoMode('text2video')).toBe(true);
    expect(isOpenArtVideoMode('preview-shot-plan')).toBe(false);
    expect(isOpenArtCliSubmittableMode('image2video')).toBe(true);
    expect(isOpenArtCliSubmittableMode('element2video')).toBe(false);
    expect(isOpenArtCliSubmittableMode('generate-shot-video')).toBe(false);
    expect(openArtNeedsReference('image2video')).toBe(true);
    expect(openArtNeedsReference('text2video')).toBe(false);
  });

  it('lists modes from image + video buckets', () => {
    const modes = listModesForModel({
      id: 'demo',
      modes: {
        image: [{ mode: 'text2image' }],
        video: [{ mode: 'text2video' }, { mode: 'element2video' }],
      },
    });
    expect(modes.map((m) => m.mode)).toEqual([
      'text2image',
      'text2video',
      'element2video',
    ]);
  });

  it('builds catalog mode list in stable order', () => {
    const catalog = listOpenArtCatalogModes([
      {
        id: 'smart-shot',
        modes: {
          image: [{ mode: 'preview-shot-plan', description: 'Plan' }],
          video: [{ mode: 'generate-shot-video', description: 'Shot video' }],
        },
      },
      {
        id: 'kling',
        modes: {
          video: [
            { mode: 'text2video' },
            { mode: 'image2video' },
            { mode: 'element2video' },
          ],
        },
      },
    ]);
    expect(catalog.map((m) => m.mode)).toEqual([
      'text2video',
      'image2video',
      'element2video',
      'preview-shot-plan',
      'generate-shot-video',
    ]);
    expect(catalog.find((m) => m.mode === 'element2video')?.cliSubmittable).toBe(false);
  });
});

describe('OpenArt generate video argv', () => {
  it('builds text2video argv with optional duration/aspect/resolution', () => {
    const argv = buildGenerateVideoArgv({
      prompt: 'a paper boat',
      modelId: 'kling-4-omni',
      duration: 8,
      aspectRatio: '16:9',
      resolution: '720p',
      async: true,
    });
    expect(argv.slice(0, 2)).toEqual(['generate', 'video']);
    expect(argv).toContain('--model');
    expect(argv).toContain('kling-4-omni');
    expect(argv).toContain('--duration');
    expect(argv).toContain('8');
    expect(argv).toContain('--aspect-ratio');
    expect(argv).toContain('16:9');
    expect(argv).toContain('--resolution');
    expect(argv).toContain('720p');
    expect(argv).toContain('--async');
    expect(argv).not.toContain('--image');
  });

  it('adds --image for image2video and rejects relative paths', () => {
    const abs = path.resolve('C:/tmp/ref.png');
    const argv = buildGenerateVideoArgv({
      prompt: 'slow zoom',
      modelId: 'kling-4-omni',
      imagePath: abs,
      dryRun: true,
    });
    expect(argv).toContain('--image');
    expect(argv).toContain(abs);
    expect(argv).toContain('--dry-run');
    expect(() => buildGenerateVideoArgv({
      prompt: 'x',
      modelId: 'kling-4-omni',
      imagePath: 'rel.png',
    })).toThrow(OpenArtCliError);
  });
});

describe('OpenArt non-submittable mode gate', () => {
  beforeEach(() => {
    clearOpenArtSessionState();
  });

  it('rejects approve for element2video estimate', async () => {
    __testSeedEstimate({
      estimateId: 'est_element001',
      prompt: 'dog in jungle',
      modelId: 'kling-4-omni',
      mode: 'element2video',
      media: 'video',
      cliSubmittable: false,
      imagePaths: [],
      totalCredits: 10,
    });
    await expect(approveAndGenerate({
      estimateId: 'est_element001',
      confirmSpend: true,
    })).rejects.toMatchObject({ code: 'MODE_NOT_CLI_SUBMITTABLE' });
    expect(__testGetEstimate('est_element001')?.spent).toBeFalsy();
  });

  it('requires reference image when estimating image2video', async () => {
    await expect(createEstimate({
      prompt: 'animate',
      modelId: 'kling-4-omni',
      mode: 'image2video',
    })).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
  });
});

describe('OpenArt video UI wiring', () => {
  it('controls list video/shot modes and Results imports Videos', () => {
    const controls = readOpenArtControlsSource();
    expect(controls).toMatch(/listOpenArtCatalogModes/);
    expect(controls).toMatch(/MODE_NOT_CLI_SUBMITTABLE|cliSubmittable|modeCliLimit/);
    expect(controls).toMatch(/image2video/);

    const results = fs.readFileSync(
      path.resolve(HERE, '../editor/openart/OpenArtResults.jsx'),
      'utf8',
    );
    expect(results).toMatch(/Import to Videos/);
    expect(results).toMatch(/openArtImportVideo/);
    expect(results).toMatch(/bb-openart__preview-video/);
  });

  it('documents video import and CLI mode limit in hover help', () => {
    expect(getHelpEntry('openart.importVideo')?.title).toBe('Import to Videos');
    expect(getHelpEntry('openart.mode')?.tips?.toLowerCase()).toMatch(/cli/);
    expect(getHelpEntry('openart.modeCliLimit')?.body?.toLowerCase()).toMatch(/0\.1\.1|estimate/);
  });
});
