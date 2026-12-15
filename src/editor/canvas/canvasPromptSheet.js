/**
 * Object List → OpenArt reference sheet from the Whiteboard (optional full generate).
 */

import {
  addGenerationReferences,
  selectAiProvider,
  setSelectedPromptTemplateId,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  getOpenArtComposedPrompt,
  getOpenArtUiState,
  openArtApplySeed,
  openArtConnect,
  openArtEstimate,
  openArtGenerate,
  subscribeOpenArtUi,
} from '../openart/openArtUiStore.js';
import {
  openArtSupportsReferenceImages,
  preferReferenceMode,
} from '../projectArt/generation.js';
import {
  getProjectArtState,
  projectArtSaveFromStaging,
} from '../projectArt/projectArtStore.js';
import { isOpenArtCliSubmittableMode, openArtModeLabel } from '../../providers/openart/openArtModes.js';
import {
  composeCanvasPrompt,
  parseObjectListItems,
} from './canvasPromptCompose.js';
import { stageLinkedCanvasImages } from './canvasPromptRefs.js';
import { placeArtImageBesideItem } from './canvasActions.js';

/**
 * Selected items for the checklist. Unset / non-array → all items selected.
 * @param {string} text
 * @param {string[]|null|undefined} selectedListItems
 * @returns {string[]}
 */
export function effectiveSelectedObjectList(text, selectedListItems) {
  const items = parseObjectListItems(text);
  if (!Array.isArray(selectedListItems)) return items;
  const set = new Set(selectedListItems.map((s) => String(s).trim()).filter(Boolean));
  return items.filter((item) => set.has(item));
}

/**
 * Toggle one list label in the selection (explicit array after first toggle).
 * @param {string} text
 * @param {string[]|null|undefined} selectedListItems
 * @param {string} label
 * @returns {string[]}
 */
export function toggleObjectListSelection(text, selectedListItems, label) {
  const items = parseObjectListItems(text);
  const target = String(label || '').trim();
  if (!target || !items.includes(target)) {
    return effectiveSelectedObjectList(text, selectedListItems);
  }
  const current = effectiveSelectedObjectList(text, selectedListItems);
  const on = current.includes(target);
  const next = on
    ? current.filter((x) => x !== target)
    : [...current, target];
  return items.filter((item) => next.includes(item));
}

/** @typedef {{ phase: string, percent: number, label: string }} CanvasSheetProgress */

/**
 * Map OpenArt UI phase → whiteboard progress.
 * @param {string} phase
 * @returns {CanvasSheetProgress}
 */
export function sheetProgressFromOpenArtPhase(phase) {
  switch (String(phase || '')) {
    case 'estimating':
      return { phase: 'estimating', percent: 18, label: 'Estimating…' };
    case 'estimated':
      return { phase: 'estimated', percent: 28, label: 'Estimate ready' };
    case 'submitting':
      return { phase: 'submitting', percent: 42, label: 'Submitting…' };
    case 'running':
      return { phase: 'running', percent: 68, label: 'Generating sheet…' };
    case 'completed':
      return { phase: 'completed', percent: 88, label: 'Saving to board…' };
    case 'failed':
      return { phase: 'failed', percent: 100, label: 'Failed' };
    default:
      return { phase: 'working', percent: 12, label: 'Working…' };
  }
}

function sheetTitleFromItems(list) {
  const head = list.slice(0, 3).join(', ');
  const more = list.length > 3 ? ` (+${list.length - 3})` : '';
  return `Object sheet · ${head}${more}`.slice(0, 80);
}

/**
 * Seed OpenArt with an Object List sheet for the given props (no spend).
 * @param {{
 *   items?: string[],
 *   linkedImages?: object[],
 *   registry?: object | null,
 *   navigate?: boolean,
 * }} opts
 */
export async function seedOpenArtObjectListSheet({
  items = [],
  linkedImages = [],
  registry = null,
  navigate = false,
} = {}) {
  const list = (Array.isArray(items) ? items : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  if (!list.length) {
    const err = new Error('Select at least one object for the sheet.');
    err.code = 'NO_SELECTION';
    throw err;
  }

  const instruction = list.join('\n');
  const composed = composeCanvasPrompt({
    purposeId: 'object_list',
    instruction,
    providerId: 'openart',
  });

  selectAiProvider('openart', { navigate: navigate === true });
  setSelectedPromptTemplateId(composed.templateId);

  const staged = await stageLinkedCanvasImages(linkedImages, registry);
  if (staged.artItemIds.length) {
    const artState = getProjectArtState();
    const refs = staged.artItemIds.map((id) => (
      artState.library?.items?.find((x) => x.id === id)
      || artState.externalItemsById?.[id]
    )).filter(Boolean);
    if (refs.length) addGenerationReferences(refs);
  }

  await openArtConnect().catch(() => {});
  let mode = 'text2image';
  if (staged.referenceStagingPath) {
    const oa = getOpenArtUiState();
    const model = oa.imageModels.find((m) => m.id === oa.modelId);
    const availableModes = model?.modes?.image || [{ mode: 'text2image' }];
    const schemaProperties = oa.form?.jsonSchema?.properties || {};
    const supportsRefs = openArtSupportsReferenceImages({
      mode: oa.mode,
      schemaProperties,
      availableModes,
    });
    if (supportsRefs) {
      mode = preferReferenceMode({
        availableModes,
        currentMode: oa.mode,
        hasReference: true,
      }) || 'image2image';
    } else {
      mode = 'image2image';
    }
  }

  await openArtApplySeed({
    prompt: composed.promptText,
    mode,
    referenceFileName: staged.referenceFileName,
    referenceStagingPath: staged.referenceStagingPath,
    referenceStagingId: staged.referenceStagingId,
  });

  return {
    count: list.length,
    promptText: composed.promptText,
    mode,
    stagedCount: staged.count,
    list,
  };
}

/**
 * Full seamless Sheet: seed → estimate → spend confirm → generate → Project Art + board card.
 * Stays on Whiteboard. Generate click / Sheet confirm is the spend gate.
 *
 * @param {{
 *   items?: string[],
 *   linkedImages?: object[],
 *   registry?: object | null,
 *   aiItem?: { id: string, x?: number, y?: number, w?: number, h?: number },
 *   confirm?: (message: string, options?: object) => Promise<boolean>,
 *   onProgress?: (progress: CanvasSheetProgress | null) => void,
 * }} opts
 */
export async function runOpenArtObjectListSheetFromCanvas({
  items = [],
  linkedImages = [],
  registry = null,
  aiItem = null,
  confirm = null,
  onProgress = null,
} = {}) {
  const report = (p) => {
    try { onProgress?.(p); } catch { /* ignore */ }
  };

  report({ phase: 'seed', percent: 8, label: 'Preparing sheet…' });
  const seeded = await seedOpenArtObjectListSheet({
    items,
    linkedImages,
    registry,
    navigate: false,
  });

  report({ phase: 'estimating', percent: 18, label: 'Estimating…' });
  const before = getOpenArtUiState();
  const needsFreshEstimate = !before.estimate
    || before.phase === 'completed'
    || before.phase === 'failed';
  if (needsFreshEstimate) {
    const quoted = await openArtEstimate();
    if (!quoted) {
      const err = new Error(
        'OpenArt is busy — wait for the current job to finish, then try Sheet again.',
      );
      err.code = 'OPENART_BUSY';
      report(null);
      throw err;
    }
  }

  const latest = getOpenArtUiState();
  if (!latest.estimate?.estimateId) {
    const err = new Error(
      'OpenArt estimate missing — wait a moment and try Sheet again.',
    );
    err.code = 'ESTIMATE_REQUIRED';
    report(null);
    throw err;
  }
  if (!isOpenArtCliSubmittableMode(latest.mode) || latest.estimate?.cliSubmittable === false) {
    const err = new Error(
      `OpenArt CLI cannot submit “${openArtModeLabel(latest.mode)}” yet — Estimate only`,
    );
    err.code = 'MODE_NOT_CLI_SUBMITTABLE';
    throw err;
  }

  const credits = latest.estimate?.totalCredits;
  const finalPrompt = getOpenArtComposedPrompt() || seeded.promptText || '(empty prompt)';
  report({ phase: 'approve', percent: 30, label: 'Approve spend…' });

  if (typeof confirm === 'function') {
    const ok = await confirm(
      `Spend ${credits ?? '?'} OpenArt credits to generate this object sheet on the Whiteboard?\n\n`
      + `Props (${seeded.count}): ${seeded.list.join(', ')}\n\n`
      + `Final submitted prompt:\n${finalPrompt}\n\n`
      + 'This cannot be undone and will not auto-retry.',
      {
        title: 'Approve OpenArt spend',
        confirmLabel: `Spend ${credits ?? '?'} credits`,
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      report(null);
      return { cancelled: true };
    }
  }

  report({ phase: 'submitting', percent: 40, label: 'Submitting…' });
  const unsub = subscribeOpenArtUi((ui) => {
    report(sheetProgressFromOpenArtPhase(ui.phase));
  });
  let tick = null;
  let soft = 55;
  try {
    tick = setInterval(() => {
      const phase = getOpenArtUiState().phase;
      if (phase !== 'running' && phase !== 'submitting') return;
      soft = Math.min(84, soft + 2);
      report({
        phase: 'running',
        percent: soft,
        label: phase === 'submitting' ? 'Submitting…' : 'Generating sheet…',
      });
    }, 1200);

    await openArtGenerate({ confirmSpend: true });
  } finally {
    if (tick) clearInterval(tick);
    unsub();
  }

  const done = getOpenArtUiState();
  if (done.phase === 'failed' || done.job?.status === 'failed') {
    const err = new Error(done.error || 'OpenArt generation failed');
    err.code = 'GENERATE_FAILED';
    throw err;
  }
  if (!done.staging?.stagingId) {
    const err = new Error('OpenArt finished without a staged image.');
    err.code = 'NO_STAGING';
    throw err;
  }

  report({ phase: 'saving', percent: 90, label: 'Saving to board…' });
  const title = sheetTitleFromItems(seeded.list);
  const submittedPrompt = getOpenArtComposedPrompt() || seeded.promptText;
  const saved = await projectArtSaveFromStaging({
    folderPath: 'AI Assets',
    stagingId: done.staging.stagingId,
    title,
    metadata: {
      generationPrompt: submittedPrompt,
      originalGenerationPrompt: submittedPrompt,
      tags: ['object_list', 'whiteboard-sheet'],
    },
    provenance: {
      source: 'whiteboard-object-list-sheet',
      provider: 'openart',
      modelId: done.modelId,
      mode: done.mode,
      stagingId: done.staging.stagingId,
      jobId: done.job?.jobId || null,
      generationId: done.job?.generationId || null,
      objectList: seeded.list,
      finalPrompt: submittedPrompt,
      savedAt: new Date().toISOString(),
    },
  });

  let imageItemId = null;
  if (aiItem?.id && saved?.itemId) {
    imageItemId = await placeArtImageBesideItem({
      besideItemId: aiItem.id,
      artItemId: saved.itemId,
      artPath: saved.relativePath || '',
      title,
      connectFromId: aiItem.id,
    });
  }

  report({ phase: 'done', percent: 100, label: 'Sheet on board' });
  return {
    cancelled: false,
    count: seeded.count,
    itemId: saved?.itemId || null,
    imageItemId,
    credits,
  };
}
