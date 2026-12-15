/**
 * Whiteboard AI node → AI Assets wizard handoff (seed brief only; no spend).
 */

import {
  CHARACTER_WIZARD_ID,
  ENVIRONMENT_WIZARD_ID,
  PROP_WIZARD_ID,
  getAssetWizardKind,
} from '../aiAssets/assetWizards.js';
import {
  addGenerationReferences,
  selectAiProvider,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  patchAssetWizard,
  setActiveAssetWizard,
} from '../aiAssets/assetWizardStore.js';
import { getProjectArtState } from '../projectArt/projectArtStore.js';
import { getCanvasPromptPurpose } from './canvasPromptCompose.js';
import { stageLinkedCanvasImages } from './canvasPromptRefs.js';

/** @typedef {{ wizardId: string, settingId?: string }} CanvasWizardTarget */

/**
 * Map AI-node For purpose → Room / Prop / Character wizard.
 * Object List and 3D Model Reference use Prop. Other has no wizard.
 * @param {string} purposeId
 * @returns {CanvasWizardTarget | null}
 */
export function wizardTargetForCanvasPurpose(purposeId) {
  const id = String(purposeId || '').trim();
  switch (id) {
    case 'environment_concept':
      return { wizardId: ENVIRONMENT_WIZARD_ID, settingId: 'interior' };
    case 'environment_concept_outdoor':
      return { wizardId: ENVIRONMENT_WIZARD_ID, settingId: 'outdoor' };
    case 'character':
      return { wizardId: CHARACTER_WIZARD_ID };
    case 'prop':
    case 'model_3d_reference':
    case 'object_list':
      return { wizardId: PROP_WIZARD_ID };
    default:
      return null;
  }
}

/**
 * Short name for the wizard Brief title field.
 * @param {string} text
 * @returns {string}
 */
export function titleFromCanvasPromptText(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const first = raw.split(/[\n,;./|]+/)[0].trim() || raw;
  return first.slice(0, 80);
}

/**
 * Prefer Tripo/Meshy when the AI card API is a mesh provider.
 * @param {string} providerId
 * @returns {'meshy' | 'tripo' | null}
 */
export function meshProviderFromCanvasApi(providerId) {
  if (providerId === 'tripo' || providerId === 'meshy') return providerId;
  return null;
}

/**
 * Build wizard brief fields from the AI card (no store writes).
 * @param {{ purposeId?: string, text?: string, providerId?: string }} [opts]
 */
export function wizardBriefFromCanvasPrompt({
  purposeId = '',
  text = '',
  providerId = 'openart',
} = {}) {
  const target = wizardTargetForCanvasPurpose(purposeId);
  if (!target) return null;
  const purpose = getCanvasPromptPurpose(purposeId, providerId);
  const description = String(text || '').trim();
  const title = titleFromCanvasPromptText(description);
  const mesh = meshProviderFromCanvasApi(providerId);
  return {
    wizardId: target.wizardId,
    wizardTitle: getAssetWizardKind(target.wizardId)?.title || 'Wizard',
    purposeId: purpose.id,
    title,
    description,
    settingId: target.settingId || 'interior',
    meshProviderId: mesh || 'meshy',
    stepId: 'brief',
    message: 'Brief filled from Whiteboard AI node. Seed Concept when ready (no spend here).',
  };
}

/**
 * Fill the matching wizard brief, stage linked images into the generation tray,
 * and open AI Assets on that wizard. Does not Estimate or Generate.
 *
 * @param {{
 *   purposeId?: string,
 *   text?: string,
 *   providerId?: string,
 *   linkedImages?: object[],
 *   registry?: object | null,
 * }} opts
 */
export async function openCanvasAiWizard({
  purposeId = '',
  text = '',
  providerId = 'openart',
  linkedImages = [],
  registry = null,
} = {}) {
  const brief = wizardBriefFromCanvasPrompt({ purposeId, text, providerId });
  if (!brief) {
    const err = new Error('Pick For: Environment, Prop, Object List, 3D Model Reference, or Character.');
    err.code = 'NO_WIZARD';
    throw err;
  }

  const staged = await stageLinkedCanvasImages(linkedImages, registry);
  if (staged.artItemIds.length) {
    const artState = getProjectArtState();
    const refs = staged.artItemIds.map((id) => (
      artState.library?.items?.find((x) => x.id === id)
      || artState.externalItemsById?.[id]
    )).filter(Boolean);
    if (refs.length) addGenerationReferences(refs);
  }

  const linkNote = staged.count
    ? ` · ${staged.count} image${staged.count === 1 ? '' : 's'} in Generation tray`
    : '';

  setActiveAssetWizard(brief.wizardId);
  patchAssetWizard({
    stepId: brief.stepId,
    title: brief.title,
    description: brief.description,
    settingId: brief.settingId,
    meshProviderId: brief.meshProviderId,
    message: `${brief.message}${linkNote}`,
  }, brief.wizardId);
  selectAiProvider(brief.wizardId);

  return {
    wizardId: brief.wizardId,
    wizardTitle: brief.wizardTitle,
    stagedCount: staged.count,
  };
}
