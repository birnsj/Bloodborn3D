/**
 * Whiteboard → Tripo / Meshy mesh jobs with on-board preview (Save later).
 */

import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';
import { importMeshyMesh } from '../../io/meshyClient.js';
import { importTripoMesh } from '../../io/tripoClient.js';
import { bakeMeshThumbnailBlob } from '../assets/meshThumbnailBake.js';
import {
  getMeshyUiState,
  meshyApplySeed,
  meshyEstimate,
  meshyGenerate,
} from '../meshy/meshyUiStore.js';
import { projectArtImportImage } from '../projectArt/projectArtStore.js';
import {
  getTripoUiState,
  tripoConnect,
  tripoEstimate,
  tripoGenerate,
  tripoSetFormValue,
  tripoSetMode,
  tripoSetPrompt,
  tripoSetReference,
} from '../tripo/tripoUiStore.js';
import { selectAiProvider } from '../aiAssets/aiAssetsUiStore.js';
import { parseObjectListItems } from './canvasPromptCompose.js';
import { effectiveSelectedObjectList } from './canvasPromptSheet.js';
import { stageLinkedCanvasImages } from './canvasPromptRefs.js';
import { placeConnectedMeshThumbnail } from './canvasActions.js';
import {
  addCanvasMeshPreview,
  clearCanvasMeshPreviewsForAi,
  getCanvasMeshPreviewState,
  removeCanvasMeshPreview,
} from './canvasMeshPreviewStore.js';

export const CANVAS_MESH_SCOPES = Object.freeze([
  { id: 'whole_sheet', label: 'Whole sheet' },
  { id: 'each_selected', label: 'Each checked' },
]);

export const DEFAULT_CANVAS_MESH_SCOPE = 'whole_sheet';

export function normalizeCanvasMeshScope(id) {
  const s = String(id || '').trim();
  return CANVAS_MESH_SCOPES.some((x) => x.id === s) ? s : DEFAULT_CANVAS_MESH_SCOPE;
}

/**
 * Names to generate when scope is each_selected.
 * @param {{ text?: string, selectedListItems?: string[]|null, purposeId?: string }} opts
 */
export function meshNamesForEachSelected({
  text = '',
  selectedListItems = null,
  purposeId = '',
} = {}) {
  if (String(purposeId || '') === 'object_list') {
    return effectiveSelectedObjectList(text, selectedListItems);
  }
  return parseObjectListItems(text);
}

function previewLayout(aiItem, index) {
  const baseX = (aiItem?.x || 0) + (aiItem?.w || 320) + 40;
  const baseY = (aiItem?.y || 0);
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    x: baseX + col * 240,
    y: baseY + row * 220,
    w: 220,
    h: 200,
  };
}

/**
 * Orbit preview card + baked PNG thumb on the board, connected to the AI node.
 * @param {{
 *   aiItem?: object,
 *   index?: number,
 *   title: string,
 *   providerId: 'tripo'|'meshy',
 *   modelUrl: string,
 *   tripoRelativePath?: string|null,
 *   meshyJobId?: string|null,
 * }} opts
 */
export async function placeGeneratedMeshOnBoard({
  aiItem = null,
  index = 0,
  title,
  providerId,
  modelUrl,
  tripoRelativePath = null,
  meshyJobId = null,
} = {}) {
  const layout = previewLayout(aiItem, index);
  const preview = addCanvasMeshPreview({
    title,
    providerId,
    modelUrl,
    aiItemId: aiItem?.id || '',
    tripoRelativePath,
    meshyJobId,
    ...layout,
  });

  let thumbItemId = null;
  try {
    const blob = await bakeMeshThumbnailBlob(modelUrl, { size: 256 });
    const safeName = String(title || 'mesh-thumb')
      .replace(/[^\w-]+/g, '_')
      .slice(0, 48) || 'mesh-thumb';
    const file = new File([blob], `${safeName}.png`, { type: 'image/png' });
    const imported = await projectArtImportImage({
      folder: 'AI Assets/Mesh Thumbs',
      file,
      title: title || 'Mesh thumb',
      tags: ['mesh-thumb', 'whiteboard'],
    });
    if (aiItem?.id && imported?.itemId) {
      thumbItemId = await placeConnectedMeshThumbnail({
        aiItemId: aiItem.id,
        artItemId: imported.itemId,
        artPath: imported.relativePath || '',
        title,
        index,
      });
    }
  } catch (err) {
    console.warn('[canvas-mesh] thumbnail bake/import failed:', err?.message || err);
  }

  return { preview, thumbItemId };
}

/**
 * @param {{
 *   providerId: string,
 *   meshScopeId?: string,
 *   text?: string,
 *   purposeId?: string,
 *   selectedListItems?: string[]|null,
 *   linkedImages?: object[],
 *   registry?: object|null,
 *   aiItem?: object,
 *   confirm?: (msg: string, opts?: object) => Promise<boolean>,
 *   onProgress?: (p: { phase: string, percent: number, label: string }|null) => void,
 * }} opts
 */
export async function runCanvasMeshGenerate({
  providerId = 'tripo',
  meshScopeId = DEFAULT_CANVAS_MESH_SCOPE,
  text = '',
  purposeId = '',
  selectedListItems = null,
  linkedImages = [],
  registry = null,
  aiItem = null,
  confirm = null,
  onProgress = null,
} = {}) {
  const report = (p) => {
    try { onProgress?.(p); } catch { /* ignore */ }
  };
  let scope = normalizeCanvasMeshScope(meshScopeId);
  const provider = providerId === 'meshy' ? 'meshy' : 'tripo';

  // Meshy is image-to-3D only — Each checked needs Tripo text-to-3D.
  if (scope === 'each_selected' && provider === 'meshy') {
    report({
      phase: 'fallback',
      percent: 8,
      label: 'Meshy needs Whole sheet — switching…',
    });
    scope = 'whole_sheet';
  }

  // Each checked with no list names → Whole sheet when an image is linked.
  if (scope === 'each_selected') {
    const names = meshNamesForEachSelected({ text, selectedListItems, purposeId });
    if (!names.length) {
      if (linkedImages?.length) {
        report({
          phase: 'fallback',
          percent: 8,
          label: 'No checked props — using Whole sheet…',
        });
        scope = 'whole_sheet';
      } else {
        const err = new Error(
          'Each checked needs Object List items (or a brief list in the prompt). '
          + 'Or pick Whole sheet and link an image.',
        );
        err.code = 'NO_SELECTION';
        report(null);
        throw err;
      }
    }
  }

  selectAiProvider(provider, { navigate: false });

  if (scope === 'whole_sheet') {
    return runWholeSheet({
      provider, linkedImages, registry, aiItem, confirm, report, text, purposeId,
    });
  }
  return runEachSelected({
    provider,
    text,
    purposeId,
    selectedListItems,
    aiItem,
    confirm,
    report,
  });
}

async function runWholeSheet({
  provider, linkedImages, registry, aiItem, confirm, report, text, purposeId,
}) {
  report({ phase: 'stage', percent: 8, label: 'Staging image…' });
  const staged = await stageLinkedCanvasImages(linkedImages, registry);
  if (!staged.referenceStagingPath) {
    const err = new Error('Link a sheet image first for Whole sheet.');
    err.code = 'IMAGE_REQUIRED';
    throw err;
  }

  if (provider === 'meshy') {
    meshyApplySeed({
      reference: {
        absolutePath: staged.referenceStagingPath,
        previewUrl: null,
        title: staged.referenceFileName || 'Board sheet',
        source: 'canvas',
      },
      settings: {
        prompt: String(text || '').trim() || 'Game-ready props from reference sheet',
        asset_category: purposeId === 'character' ? 'character' : 'prop',
      },
    });
    report({ phase: 'estimating', percent: 20, label: 'Estimating Meshy…' });
    const estimate = await meshyEstimate();
    const credits = estimate?.totalCredits ?? estimate?.credits;
    report({ phase: 'approve', percent: 32, label: 'Approve spend…' });
    if (typeof confirm === 'function') {
      const ok = await confirm(
        `Spend ${credits ?? '?'} Meshy credits for one Whole-sheet mesh on the Whiteboard?\n\n`
        + 'Preview stays on the board until you Save.',
        {
          title: 'Approve Meshy spend',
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
    report({ phase: 'running', percent: 45, label: 'Generating mesh…' });
    const job = await meshyGenerate({ confirmSpend: true });
    if (job?.phase === 'failed') {
      throw new Error(job.error || 'Meshy generation failed');
    }
    const modelUrl = job?.modelUrl || null;
    if (!modelUrl) throw new Error('Meshy finished without a preview URL');
    if (aiItem?.id) clearCanvasMeshPreviewsForAi(aiItem.id);
    report({ phase: 'thumb', percent: 90, label: 'Placing thumbnail…' });
    await placeGeneratedMeshOnBoard({
      aiItem,
      index: 0,
      title: 'Sheet mesh',
      providerId: 'meshy',
      modelUrl,
      meshyJobId: job.jobId || null,
    });
    report({ phase: 'done', percent: 100, label: 'Preview + thumb on board' });
    return { cancelled: false, count: 1, provider: 'meshy' };
  }

  // Tripo image-to-model
  await tripoConnect().catch(() => {});
  tripoSetMode('image-to-model');
  tripoSetPrompt(String(text || '').trim() || 'Game-ready props from reference sheet');
  tripoSetFormValue('asset_category', purposeId === 'character' ? 'character' : 'prop');
  tripoSetReference({
    stagingPath: staged.referenceStagingPath,
    absolutePath: staged.referenceStagingPath,
    previewUrl: null,
    title: staged.referenceFileName || 'Board sheet',
    source: 'canvas',
  });
  report({ phase: 'estimating', percent: 20, label: 'Estimating Tripo…' });
  const estimate = await tripoEstimate();
  const credits = estimate?.totalCredits ?? estimate?.credits;
  report({ phase: 'approve', percent: 32, label: 'Approve spend…' });
  if (typeof confirm === 'function') {
    const ok = await confirm(
      `Spend ${credits ?? '?'} Tripo credits for one Whole-sheet mesh on the Whiteboard?\n\n`
      + 'Preview stays on the board until you Save.',
      {
        title: 'Approve Tripo spend',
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
  report({ phase: 'running', percent: 45, label: 'Generating mesh…' });
  await tripoGenerate({ confirmSpend: true });
  const job = getTripoUiState().job;
  const modelUrl = job?.modelUrl || null;
  if (!modelUrl) throw new Error('Tripo finished without a preview URL');
  if (aiItem?.id) clearCanvasMeshPreviewsForAi(aiItem.id);
  report({ phase: 'thumb', percent: 90, label: 'Placing thumbnail…' });
  await placeGeneratedMeshOnBoard({
    aiItem,
    index: 0,
    title: 'Sheet mesh',
    providerId: 'tripo',
    modelUrl,
    tripoRelativePath: job.modelRelativePath || null,
  });
  report({ phase: 'done', percent: 100, label: 'Preview + thumb on board' });
  return { cancelled: false, count: 1, provider: 'tripo' };
}

async function runEachSelected({
  provider, text, purposeId, selectedListItems, aiItem, confirm, report,
}) {
  const names = meshNamesForEachSelected({ text, selectedListItems, purposeId });
  if (!names.length) {
    const err = new Error('Check at least one object for Each checked.');
    err.code = 'NO_SELECTION';
    throw err;
  }

  await tripoConnect().catch(() => {});
  report({ phase: 'estimating', percent: 12, label: `Estimating 1/${names.length}…` });
  tripoSetMode('text-to-model');
  tripoSetPrompt(names[0]);
  tripoSetFormValue('asset_category', purposeId === 'character' ? 'character' : 'prop');
  const firstEst = await tripoEstimate();
  const unit = Number(firstEst?.totalCredits ?? firstEst?.credits);
  const approx = Number.isFinite(unit) ? unit * names.length : null;

  report({ phase: 'approve', percent: 22, label: 'Approve spend…' });
  if (typeof confirm === 'function') {
    const ok = await confirm(
      `Generate ${names.length} Tripo text-to-3D mesh${names.length === 1 ? '' : 'es'} on the Whiteboard?\n\n`
      + (approx != null ? `About ${approx} credits (${unit} × ${names.length}; each job is re-quoted).\n\n` : '')
      + `Props:\n${names.join('\n')}\n\n`
      + 'Previews stay on the board until you Save.',
      {
        title: 'Approve Tripo batch',
        confirmLabel: approx != null ? `Spend ~${approx} credits` : 'Approve batch',
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      report(null);
      return { cancelled: true };
    }
  }

  if (aiItem?.id) clearCanvasMeshPreviewsForAi(aiItem.id);
  let done = 0;
  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    const pct = 25 + Math.round((i / names.length) * 70);
    report({
      phase: 'running',
      percent: pct,
      label: `Generating ${i + 1}/${names.length}: ${name}`,
    });
    tripoSetMode('text-to-model');
    tripoSetPrompt(name);
    tripoSetFormValue('asset_category', purposeId === 'character' ? 'character' : 'prop');
    await tripoEstimate();
    await tripoGenerate({ confirmSpend: true });
    const job = getTripoUiState().job;
    const modelUrl = job?.modelUrl || null;
    if (!modelUrl) {
      throw new Error(`Tripo finished without a preview for “${name}”`);
    }
    await placeGeneratedMeshOnBoard({
      aiItem,
      index: i,
      title: name,
      providerId: 'tripo',
      modelUrl,
      tripoRelativePath: job.modelRelativePath || null,
    });
    done += 1;
  }

  report({ phase: 'done', percent: 100, label: `${done} previews + thumbs on board` });
  return { cancelled: false, count: done, provider };
}

/**
 * Import one preview into Project Content via folder picker, then drop the preview card.
 * @param {object} preview
 * @param {{ refreshRegistry?: Function, destination?: object|null }} [opts]
 */
export async function saveCanvasMeshPreview(preview, {
  refreshRegistry = null,
  destination = null,
} = {}) {
  if (!preview?.modelUrl) {
    throw new Error('Nothing to save');
  }
  const dest = destination || await pickAiAssetDestination({
    title: 'Save mesh to Project Content',
    kindRoot: 'Meshes',
    packageName: preview.title || 'Whiteboard Mesh',
    folders: ['Meshes', 'Meshes/AI Assets'],
  });
  if (!dest) return { cancelled: true };

  const folder = dest.primaryFolder || null;
  const textureFolder = dest.textureFolder || null;
  const name = dest.packageName || preview.title || 'Whiteboard Mesh';

  if (preview.providerId === 'meshy') {
    const jobId = preview.meshyJobId || getMeshyUiState().job?.jobId;
    if (!jobId) {
      const err = new Error('Meshy job missing — re-run Whole sheet, then Save.');
      err.code = 'JOB_STALE';
      throw err;
    }
    await importMeshyMesh({
      jobId,
      name,
      folder,
      textureFolder,
      character: false,
    });
  } else {
    const relativePath = preview.tripoRelativePath
      || getTripoUiState().job?.modelRelativePath;
    if (!relativePath) {
      const err = new Error('Tripo mesh path missing — re-run Generate, then Save.');
      err.code = 'NO_MODEL';
      throw err;
    }
    await importTripoMesh({
      relativePath,
      name,
      folder,
      textureFolder,
      character: false,
    });
  }
  removeCanvasMeshPreview(preview.id);
  if (typeof refreshRegistry === 'function') await refreshRegistry();
  return { cancelled: false, folder, name };
}

/**
 * One folder pick, then import previews into that folder.
 * @param {{ refreshRegistry?: Function, aiItemId?: string|null }} [opts]
 */
export async function saveAllCanvasMeshPreviews({
  refreshRegistry = null,
  aiItemId = null,
} = {}) {
  const all = getCanvasMeshPreviewState().previews;
  const list = aiItemId
    ? all.filter((p) => p.aiItemId === String(aiItemId))
    : [...all];
  if (!list.length) {
    const err = new Error(
      aiItemId
        ? 'No mesh previews for this AI node to save.'
        : 'No mesh previews to save.',
    );
    err.code = 'EMPTY';
    throw err;
  }
  const dest = await pickAiAssetDestination({
    title: 'Save meshes to Project Content',
    kindRoot: 'Meshes',
    packageName: list[0].title || 'Whiteboard Mesh',
    folders: ['Meshes', 'Meshes/AI Assets'],
  });
  if (!dest) return { cancelled: true, saved: 0 };
  let saved = 0;
  for (const preview of list) {
    const packageName = list.length === 1
      ? (dest.packageName || preview.title)
      : preview.title;
    await saveCanvasMeshPreview(preview, {
      refreshRegistry: null,
      destination: { ...dest, packageName },
    });
    saved += 1;
  }
  if (typeof refreshRegistry === 'function') await refreshRegistry();
  return { cancelled: false, saved };
}
