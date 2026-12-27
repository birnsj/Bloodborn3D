/**
 * Phase 2H.1C — AI Assets workspace (mocked; never spends credits).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_CATEGORIES,
  AI_PROVIDERS,
  DEFAULT_AI_PROVIDER_ID,
  getAiProvider,
} from '../editor/aiAssets/providers.js';
import {
  __testResetAiAssetsUi,
  getAiAssetsUiState,
  selectAiProvider,
} from '../editor/aiAssets/aiAssetsUiStore.js';
import {
  humanizeFieldName,
  partitionPrimaryForLayout,
  partitionSchemaKeys,
} from '../editor/openart/schemaFormKeys.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import { readOpenArtControlsSource } from './helpers/openArtControlsSource.js';

const controlsSource = readOpenArtControlsSource();

describe('Phase 2H.1C — AI Assets workspace catalog', () => {
  it('registers Project Art and AI Assets as separate workspaces', () => {
    expect(WORKSPACES.find((w) => w.id === 'projectArt')?.label).toBe('Project Art');
    expect(WORKSPACES.find((w) => w.id === 'ai')?.label).toBe('AI Assets');
  });

  it('AI Assets shell is generation-only (no Project Art tab)', () => {
    const shell = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../editor/aiAssets/AiAssetsWorkspace.jsx'),
      'utf8',
    );
    expect(shell).not.toContain('ProjectArtLibraryPanel');
    expect(shell).not.toContain('setAiAssetsSection');
    expect(shell).toContain('MeshyControls');
    expect(shell).toContain('OpenArtControls');
    expect(shell).toContain('ElevenLabsControls');
    expect(shell).toContain('TripoControls');
    expect(shell).toContain('TripoMcpControls');
    expect(shell).toContain('AiAssetsProjectArtNav');
  });

  it('left rail mounts Project Art folder browse for generation references', () => {
    const nav = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../editor/aiAssets/AiAssetsProjectArtNav.jsx'),
      'utf8',
    );
    expect(nav).toContain('ProjectArtNav');
    expect(nav).toContain('embedded');
    expect(nav).toContain('showTags={false}');
    expect(nav).toContain('addItemsAsGenerationReferences');
    expect(nav).toContain('setProjectArtItemsDragData');
    expect(nav).toContain('useProjectArtRailStore');
    const projectNav = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt/panel/ProjectArtNav.jsx'),
      'utf8',
    );
    expect(projectNav).toContain('Collapse All');
    expect(projectNav).toContain('collapseAllExpandedPaths');
  });

  it('groups wizards, image, 3D, and sound providers with coming-soon slots', () => {
    expect(AI_PROVIDER_CATEGORIES.map((c) => c.id)).toEqual(['wizards', 'image', 'mesh', 'sound']);
    expect(getAiProvider('wizard-environment')?.status).toBe('available');
    expect(getAiProvider('wizard-prop')?.status).toBe('available');
    expect(getAiProvider('wizard-character')?.status).toBe('available');
    expect(getAiProvider('openart')?.status).toBe('available');
    expect(getAiProvider('comfyui')?.status).toBe('coming_soon');
    expect(getAiProvider('meshy')?.status).toBe('available');
    expect(getAiProvider('elevenlabs')?.status).toBe('available');
    expect(getAiProvider('tripo')?.status).toBe('available');
    expect(getAiProvider('tripo-studio')?.status).toBe('available');
    expect(AI_PROVIDERS).toHaveLength(9);
  });

  it('defaults selection to OpenArt and preserves selection across store reads', () => {
    __testResetAiAssetsUi();
    expect(getAiAssetsUiState().selectedProviderId).toBe(DEFAULT_AI_PROVIDER_ID);
    selectAiProvider('meshy');
    expect(getAiAssetsUiState().selectedProviderId).toBe('meshy');
    selectAiProvider('openart');
    expect(getAiAssetsUiState().selectedProviderId).toBe('openart');
    __testResetAiAssetsUi();
  });

  it('removes standalone OpenArt dock / Content Browser folder', () => {
    expect(DOCK_PANELS.openart).toBeUndefined();
    expect(ASSET_FOLDERS).not.toContain('OpenArt');
  });
});

describe('Phase 2H.1C — dynamic schema partitioning', () => {
  it('keeps primary generation fields visible and advances the rest', () => {
    const { primary, advanced } = partitionSchemaKeys({
      prompt: { type: 'string' },
      image: { type: 'string' },
      aspectRatio: { type: 'string', enum: ['1:1', '16:9'] },
      resolution: { type: 'string', enum: ['1K', '2K'] },
      negativePrompt: { type: 'string' },
      seed: { type: 'integer' },
      guidance: { type: 'number', minimum: 1, maximum: 20 },
      steps: { type: 'integer' },
      weirdNested: { type: 'object' },
    });
    expect(primary).toEqual(expect.arrayContaining(['aspectRatio', 'resolution', 'negativePrompt']));
    expect(primary).not.toContain('prompt');
    expect(primary).not.toContain('image');
    expect(advanced).toEqual(expect.arrayContaining(['seed', 'guidance', 'steps', 'weirdNested']));
  });

  it('humanizes camelCase field names', () => {
    expect(humanizeFieldName('aspectRatio')).toBe('Aspect Ratio');
    expect(humanizeFieldName('negative_prompt')).toBe('Negative prompt');
  });

  it('keeps image count on its own row and packs ratio / resolution compactly', () => {
    const { count, compact, rest, advanced } = partitionPrimaryForLayout({
      prompt: { type: 'string' },
      imageCount: { type: 'integer' },
      aspectRatio: { type: 'string', enum: ['1:1'] },
      resolution: { type: 'string', enum: ['1K'] },
      negativePrompt: { type: 'string' },
      seed: { type: 'integer' },
    });
    expect(count).toEqual(['imageCount']);
    expect(compact).toEqual(['aspectRatio', 'resolution']);
    expect(rest).toEqual(['negativePrompt']);
    expect(advanced).toEqual(['seed']);
  });
});

describe('Phase 2H.1C — selected region visual', () => {
  it('renders a RegionPreview thumb beside the selected-region summary', () => {
    expect(controlsSource).toContain('function RegionPreview');
    expect(controlsSource).toContain('bb-openart__region-thumb');
    expect(controlsSource).toContain('regionCropSrc');
    expect(controlsSource).toContain('regionSourceSrc');
    expect(controlsSource).toContain('Selected region:');
  });
});
