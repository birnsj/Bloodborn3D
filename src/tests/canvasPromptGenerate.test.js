import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CANVAS_PROMPT_DEFAULT_PROVIDER,
  CANVAS_PROMPT_DEFAULT_PURPOSE,
  createConnector,
  createImageItem,
  createPromptItem,
  createCanvas,
  normalizeCanvas,
  addConnector,
} from '../core/canvasDoc.js';
import {
  CANVAS_IMAGE_PROMPT_PURPOSES,
  composeCanvasPrompt,
  getCanvasPromptPurpose,
  isCanvasMeshProvider,
  isCanvasTextPurpose,
  modesForProvider,
  purposesForProvider,
  resolveCanvasModeId,
} from '../editor/canvas/canvasPromptCompose.js';
import {
  meshNamesForEachSelected,
  normalizeCanvasMeshScope,
} from '../editor/canvas/canvasPromptMesh.js';
import {
  addCanvasMeshPreview,
  __testResetCanvasMeshPreviews,
  getCanvasMeshPreviewState,
} from '../editor/canvas/canvasMeshPreviewStore.js';
import { linkedImageItemsFor } from '../editor/canvas/canvasPromptRefs.js';
import {
  buildCanvasTextUserMessage,
  CANVAS_OBJECT_LIST_SYSTEM,
  systemPromptForCanvasTextPurpose,
} from '../editor/canvas/canvasPromptText.js';
import {
  effectiveSelectedObjectList,
  sheetProgressFromOpenArtPhase,
  toggleObjectListSelection,
} from '../editor/canvas/canvasPromptSheet.js';
import {
  meshProviderFromCanvasApi,
  titleFromCanvasPromptText,
  wizardBriefFromCanvasPrompt,
  wizardTargetForCanvasPurpose,
} from '../editor/canvas/canvasPromptWizard.js';
import {
  CHARACTER_WIZARD_ID,
  ENVIRONMENT_WIZARD_ID,
  PROP_WIZARD_ID,
} from '../editor/aiAssets/assetWizards.js';
import { getPromptTemplate } from '../editor/projectArt/promptTemplates.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Canvas AI node', () => {
  it('uses an AI toolbar button; For stays full when linking / switching API', () => {
    const bar = read('editor/canvas/CanvasToolbar.jsx');
    expect(bar).toContain('placeAiNodeAtViewCenter');
    expect(bar).toMatch(/>\s*AI\s*</);

    const node = read('editor/canvas/CanvasPromptNode.jsx');
    expect(node).toContain('Generation mode');
    expect(node).toContain('modesForProvider');
    expect(node).toContain('resolveCanvasModeId');
    expect(node).toContain('tripoSetMode');
    expect(node).toContain('tripoSetReference');
    expect(node).toContain('openCanvasAiWizard');
    expect(node).toMatch(/>\s*Wizard\s*</);
    expect(node).toContain('generateCanvasTextPrompt');
    expect(node).toContain('isCanvasTextPurpose');
    expect(node).toContain('runOpenArtObjectListSheetFromCanvas');
    expect(node).toMatch(/>\s*Sheet\s*</);
    expect(node).toContain('bb-canvas-prompt-node__progress');
    expect(node).toContain('runCanvasMeshGenerate');
    expect(node).toContain('CANVAS_MESH_SCOPES');
    expect(node).toContain('Save meshes');
    expect(node).toContain('aiItemId: item.id');
    expect(node).toContain('Generation provider');
    expect(node).not.toMatch(/value="openai"\s*\n\s*disabled/);
    expect(node).toContain("helpProps('canvas.ai.generate')");
    expect(node).toContain("helpProps('canvas.ai.saveMeshes')");
    expect(bar).toContain("helpProps('canvas.toolbar.ai')");
    const actions = read('editor/canvas/canvasActions.js');
    expect(actions).toContain('placeConnectedMeshThumbnail');
    expect(actions).toContain('meshThumb: true');
    const mesh = read('editor/canvas/canvasPromptMesh.js');
    expect(mesh).toContain('placeGeneratedMeshOnBoard');
    expect(mesh).toContain('bakeMeshThumbnailBlob');
    expect(mesh).toContain('AI Assets/Mesh Thumbs');
    expect(mesh).toContain('projectArtImportImage');
    expect(mesh).toMatch(/aiItemId\s*=\s*null/);
    const sheet = read('editor/canvas/canvasPromptSheet.js');
    expect(sheet).toContain('latest.estimate?.estimateId');
    const help = read('ui/hoverHelp/canvasHelp.js');
    expect(help).toContain("'workspace.canvas'");
    expect(help).toContain("'canvas.ai.sheet'");
  });

  it('supports Whole sheet vs Each checked mesh scopes and session previews', () => {
    expect(isCanvasMeshProvider('tripo')).toBe(true);
    expect(isCanvasMeshProvider('openart')).toBe(false);
    expect(normalizeCanvasMeshScope('each_selected')).toBe('each_selected');
    expect(normalizeCanvasMeshScope('nope')).toBe('whole_sheet');
    expect(meshNamesForEachSelected({
      purposeId: 'object_list',
      text: 'a\nb\nc',
      selectedListItems: ['a', 'c'],
    })).toEqual(['a', 'c']);
    expect(meshNamesForEachSelected({
      purposeId: 'prop',
      text: '',
      selectedListItems: null,
    })).toEqual([]);
    __testResetCanvasMeshPreviews();
    addCanvasMeshPreview({
      title: 'lantern',
      providerId: 'tripo',
      modelUrl: '/api/tripo?preview=1',
      aiItemId: 'ai1',
      tripoRelativePath: 'out/lantern.glb',
      x: 10,
      y: 20,
    });
    expect(getCanvasMeshPreviewState().previews).toHaveLength(1);
    expect(getCanvasMeshPreviewState().previews[0].title).toBe('lantern');
    __testResetCanvasMeshPreviews();
  });

  it('selects Object List items for an OpenArt sheet', () => {
    const text = 'barrels\nlanterns\ntapestry';
    expect(effectiveSelectedObjectList(text, null)).toEqual([
      'barrels', 'lanterns', 'tapestry',
    ]);
    expect(toggleObjectListSelection(text, null, 'lanterns')).toEqual([
      'barrels', 'tapestry',
    ]);
    expect(effectiveSelectedObjectList(text, ['barrels'])).toEqual(['barrels']);
    expect(effectiveSelectedObjectList(text, [])).toEqual([]);
    const card = createPromptItem({
      id: 'ai-sheet',
      text,
      selectedListItems: ['barrels', 'tapestry'],
    });
    expect(card.selectedListItems).toEqual(['barrels', 'tapestry']);
  });

  it('maps OpenArt phases to sheet progress meter values', () => {
    expect(sheetProgressFromOpenArtPhase('estimating').percent).toBeLessThan(
      sheetProgressFromOpenArtPhase('running').percent,
    );
    expect(sheetProgressFromOpenArtPhase('running').label).toMatch(/Generating/i);
    expect(sheetProgressFromOpenArtPhase('completed').percent).toBeGreaterThan(80);
  });

  it('treats Object List as a text / OpenAI purpose (not Tripo/Meshy)', () => {
    expect(isCanvasTextPurpose('object_list')).toBe(true);
    expect(isCanvasTextPurpose('object_list', 'openart')).toBe(true);
    expect(isCanvasTextPurpose('object_list', 'tripo')).toBe(false);
    expect(isCanvasTextPurpose('object_list', 'meshy')).toBe(false);
    expect(isCanvasTextPurpose('prop')).toBe(false);
    expect(isCanvasTextPurpose('environment_concept')).toBe(false);
    expect(systemPromptForCanvasTextPurpose('object_list')).toContain('object lists');
    expect(CANVAS_OBJECT_LIST_SYSTEM.length).toBeGreaterThan(40);
    const msg = buildCanvasTextUserMessage({
      purposeId: 'object_list',
      text: 'tavern props',
      hasImages: true,
    });
    expect(msg).toMatch(/tavern props/i);
    expect(msg).toMatch(/Reference image/i);
  });

  it('maps For purposes to Room / Prop / Character wizards', () => {
    expect(wizardTargetForCanvasPurpose('environment_concept')).toEqual({
      wizardId: ENVIRONMENT_WIZARD_ID,
      settingId: 'interior',
    });
    expect(wizardTargetForCanvasPurpose('environment_concept_outdoor')).toEqual({
      wizardId: ENVIRONMENT_WIZARD_ID,
      settingId: 'outdoor',
    });
    expect(wizardTargetForCanvasPurpose('character')?.wizardId).toBe(CHARACTER_WIZARD_ID);
    expect(wizardTargetForCanvasPurpose('prop')?.wizardId).toBe(PROP_WIZARD_ID);
    expect(wizardTargetForCanvasPurpose('object_list')?.wizardId).toBe(PROP_WIZARD_ID);
    expect(wizardTargetForCanvasPurpose('model_3d_reference')?.wizardId).toBe(PROP_WIZARD_ID);
    expect(wizardTargetForCanvasPurpose('other')).toBeNull();
    expect(titleFromCanvasPromptText('crate, lantern, sword')).toBe('crate');
    expect(meshProviderFromCanvasApi('tripo')).toBe('tripo');
    expect(meshProviderFromCanvasApi('openart')).toBeNull();
    const brief = wizardBriefFromCanvasPrompt({
      purposeId: 'environment_concept_outdoor',
      text: 'Market square at dusk',
      providerId: 'tripo',
    });
    expect(brief).toMatchObject({
      wizardId: ENVIRONMENT_WIZARD_ID,
      settingId: 'outdoor',
      title: 'Market square at dusk',
      description: 'Market square at dusk',
      meshProviderId: 'tripo',
      stepId: 'brief',
    });
  });

  it('keeps the full For list for Tripo (does not shrink on mesh API)', () => {
    const openartIds = purposesForProvider('openart').map((p) => p.id);
    const tripoIds = purposesForProvider('tripo').map((p) => p.id);
    expect(tripoIds).toEqual(openartIds);
    expect(tripoIds).toContain('object_list');
    expect(tripoIds).toContain('environment_concept');
    expect(tripoIds).toContain('model_3d_reference');
    expect(getCanvasPromptPurpose('object_list', 'tripo').id).toBe('object_list');
    expect(CANVAS_IMAGE_PROMPT_PURPOSES.map((p) => p.id)).toEqual(openartIds);
  });

  it('prefers image modes when images are linked', () => {
    expect(resolveCanvasModeId('openart', 0)).toBe('text2image');
    expect(resolveCanvasModeId('openart', 1)).toBe('image2image');
    expect(resolveCanvasModeId('tripo', 0)).toBe('text-to-model');
    expect(resolveCanvasModeId('tripo', 1)).toBe('image-to-model');
    expect(resolveCanvasModeId('tripo', 2)).toBe('multiview-to-model');
    expect(modesForProvider('tripo').map((m) => m.id)).toContain('image-to-model');
    expect(modesForProvider('openart').map((m) => m.id)).toContain('image2image');
  });

  it('stores prompt cards with modeId and resolves linked images', () => {
    const ai = createPromptItem({ id: 'ai1', text: 'lantern', modeId: 'text2image' });
    const img = createImageItem({ id: 'img1', artItemId: 'art_1', title: 'Ref' });
    let doc = createCanvas({ items: [ai, img] });
    doc = addConnector(doc, createConnector({ from: 'img1', to: 'ai1' }));
    doc = normalizeCanvas(doc);
    expect(doc.items.find((i) => i.id === 'ai1')).toMatchObject({
      type: 'prompt',
      purposeId: CANVAS_PROMPT_DEFAULT_PURPOSE,
      providerId: CANVAS_PROMPT_DEFAULT_PROVIDER,
      modeId: 'text2image',
    });
    expect(linkedImageItemsFor(doc, 'ai1').map((i) => i.id)).toEqual(['img1']);
  });

  it('excludes meshThumb cards from AI generation references', () => {
    const ai = createPromptItem({ id: 'ai1', text: 'crate' });
    const ref = createImageItem({ id: 'img-ref', artItemId: 'art_ref', title: 'Ref' });
    const thumb = createImageItem({
      id: 'img-thumb',
      artItemId: 'art_thumb',
      title: 'Mesh',
      meshThumb: true,
    });
    let doc = createCanvas({ items: [ai, ref, thumb] });
    doc = addConnector(doc, createConnector({ from: 'img-ref', to: 'ai1' }));
    doc = addConnector(doc, createConnector({ from: 'ai1', to: 'img-thumb' }));
    doc = normalizeCanvas(doc);
    expect(doc.items.find((i) => i.id === 'img-thumb').meshThumb).toBe(true);
    expect(linkedImageItemsFor(doc, 'ai1').map((i) => i.id)).toEqual(['img-ref']);
  });

  it('composes Object List without the single-isolated-object constraint', () => {
    const result = composeCanvasPrompt({
      purposeId: 'object_list',
      instruction: 'crate, lantern, sword',
      providerId: 'openart',
    });
    expect(result.templateId).toBe('object_list');
    expect(getPromptTemplate('object_list')?.isolatedObject).toBe(false);
    expect(result.promptText.toLowerCase()).not.toMatch(/single isolated object/);
  });
});
