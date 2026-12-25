/**
 * Branch-out actions for the Project Art floating preview.
 * Reuses the same Generation / Meshy / Tripo / Whiteboard handoffs as the library.
 */
import { sendArtItemsToWhiteboard } from '../canvas/sendToWhiteboard.js';
import { getAiAssetsUiState } from '../aiAssets/aiAssetsUiStore.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
  sendProjectArtToMeshy,
  sendProjectArtToTripo,
} from './generationHandoff.js';
import { getProjectArtState } from './projectArtStore.js';

export function canHandoffProjectArtFloatItem(item) {
  if (!item?.id) return false;
  return Boolean(item.relativePath || item.source === 'gdrive' || item.driveFileId);
}

/** Prefer the live library record so prompt and Drive fields stay current. */
export function resolveProjectArtFloatHandoffItem(snap) {
  if (!snap?.id) return null;
  const state = getProjectArtState();
  const live = (state.library?.items || []).find((item) => item.id === snap.id)
    || state.externalItemsById?.[snap.id]
    || null;
  return live || snap;
}

function folderPathForItem(item) {
  const rel = String(item?.relativePath || '');
  if (rel.includes('/')) return rel.slice(0, rel.lastIndexOf('/'));
  return getProjectArtState().currentFolder || '';
}

/**
 * @param {'use-as-reference'|'send-generation'|'send-meshy'|'send-tripo'|'send-whiteboard'} action
 * @param {{ item: object, region?: object|null, registry?: object, refreshRegistry?: Function, setWorkspace?: Function }} options
 */
export async function runProjectArtFloatHandoff(action, {
  item,
  region = null,
  registry,
  refreshRegistry,
  setWorkspace,
} = {}) {
  const target = resolveProjectArtFloatHandoffItem(item);
  if (!canHandoffProjectArtFloatItem(target)) {
    return { ok: false, message: 'This preview cannot be sent from here.' };
  }

  if (action === 'use-as-reference') {
    const res = addItemsAsGenerationReferences([target]);
    return {
      ok: res.added > 0,
      message: res.added === 1 ? 'Added to Generation References' : 'Nothing added to Generation References',
    };
  }

  if (action === 'send-generation') {
    const promptText = (
      target.generationPrompt
      || target.originalGenerationPrompt
      || ''
    ).trim();
    const res = await sendProjectArtToGeneration({
      promptText,
      items: [target],
      trayRefs: getAiAssetsUiState().generationReferences,
      folderPath: folderPathForItem(target),
      promptId: target.associatedPromptIds?.[0] || null,
      assetCategory: target.provenance?.assetCategory || null,
      tileHorizontal: Boolean(target.provenance?.tileHorizontal),
      tileVertical: Boolean(target.provenance?.tileVertical),
    });
    return { ok: true, message: res?.message || 'Sent to Asset Generation' };
  }

  if (action === 'send-meshy') {
    const res = await sendProjectArtToMeshy({
      item: target,
      region: region || null,
      folderPath: folderPathForItem(target),
    });
    return { ok: true, message: res?.message || 'Sent to Meshy' };
  }

  if (action === 'send-tripo') {
    const res = await sendProjectArtToTripo({
      item: target,
      region: region || null,
      folderPath: folderPathForItem(target),
    });
    return { ok: true, message: res?.message || 'Sent to Tripo' };
  }

  if (action === 'send-whiteboard') {
    const res = await sendArtItemsToWhiteboard([target], {
      registry,
      refreshRegistry,
      setWorkspace,
    });
    return { ok: Boolean(res?.ok), message: res?.message || 'Sent to Whiteboard' };
  }

  return { ok: false, message: 'Unknown preview action' };
}
