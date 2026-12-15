/**
 * AI Assets guided wizards (seed-only pipelines).
 * Environment / Prop / Character: Brief → Concept → 3D mesh → Assemble.
 * Never estimates or spends — each paid step uses the provider UI.
 */

import { composeTemplateAssetPrompt } from '../projectArt/promptTemplates.js';
import {
  selectAiProvider,
  setGenerationOrigin,
  setSelectedPromptTemplateId,
} from './aiAssetsUiStore.js';
import { openArtApplySeed } from '../openart/openArtUiStore.js';
import { meshyApplySeed } from '../meshy/meshyUiStore.js';
import { tripoSetPrompt } from '../tripo/tripoUiStore.js';
import {
  ENVIRONMENT_WIZARD_ID,
  PROP_WIZARD_ID,
  CHARACTER_WIZARD_ID,
  getAiProvider,
} from './providers.js';

export { ENVIRONMENT_WIZARD_ID, PROP_WIZARD_ID, CHARACTER_WIZARD_ID };

export const ASSET_WIZARD_STEPS = Object.freeze([
  { id: 'brief', label: 'Brief', blurb: 'Name the subject and write a short description.' },
  { id: 'concept', label: 'Concept', blurb: 'Seed OpenArt with a pre-composed concept prompt. You Estimate / Generate there.' },
  { id: 'mesh', label: '3D mesh', blurb: 'Seed Meshy, Tripo, or Tripo Studio from the concept. You Estimate / Generate there.' },
  { id: 'assemble', label: 'Assemble', blurb: 'Bring the result into the project (no paid call from this wizard).' },
]);

export const ASSET_WIZARD_MESH_PROVIDERS = Object.freeze([
  { id: 'meshy', label: 'Meshy' },
  { id: 'tripo', label: 'Tripo' },
  { id: 'tripo-studio', label: 'Tripo Studio' },
]);

/** @typedef {{
 *   id: string,
 *   title: string,
 *   navBlurb: string,
 *   sourceTag: string,
 *   namePlaceholder: string,
 *   descriptionPlaceholder: string,
 *   briefBlurb: string,
 *   conceptBlurb: string,
 *   meshBlurb: string,
 *   assembleBlurb: string,
 *   assembleChecklist: string[],
 *   settingOptions?: Array<{ id: string, label: string, templateId: string }>,
 *   defaultSettingId?: string,
 *   conceptTemplateId: (brief: object) => string,
 *   conceptExtraLines: (brief: object, name: string) => string[],
 *   meshPromptLines: (brief: object, name: string) => string[],
 *   defaultMeshProviderId?: string,
 * }} AssetWizardKind */

/** @type {Record<string, AssetWizardKind>} */
export const ASSET_WIZARD_KINDS = Object.freeze({
  [ENVIRONMENT_WIZARD_ID]: {
    id: ENVIRONMENT_WIZARD_ID,
    title: 'Room / Location',
    navBlurb: 'Full-environment concept → 3D → Level assemble (step spend; no auto-pay)',
    sourceTag: 'environment-wizard',
    namePlaceholder: 'Throne hall, cave mouth, market square…',
    descriptionPlaceholder: 'Mood, architecture, materials, lighting, what the player should feel…',
    briefBlurb: 'Name the room or location and write a short description.',
    conceptBlurb: 'Seed OpenArt with a full-environment concept prompt. You Estimate / Generate there.',
    meshBlurb: 'Seed Meshy, Tripo, or Tripo Studio from the concept. You Estimate / Generate there.',
    assembleBlurb: 'Place the result in a Level as a full environment (no paid call).',
    assembleChecklist: [
      'Import or Accept the mesh into Project Content when the job finishes.',
      'Open Level — place the mesh, or carve a matching subtractive room.',
      'Add sky / Lighting Rig from New Level or Environment tools (no AI spend).',
    ],
    settingOptions: [
      { id: 'interior', label: 'Interior', templateId: 'environment_concept' },
      { id: 'outdoor', label: 'Outdoor', templateId: 'environment_concept_outdoor' },
    ],
    defaultSettingId: 'interior',
    conceptTemplateId: (brief) => (
      brief?.settingId === 'outdoor' ? 'environment_concept_outdoor' : 'environment_concept'
    ),
    conceptExtraLines: (brief, name) => [
      `Location: ${name}.`,
      String(brief?.description || '').trim(),
      'Full readable environment — architecture, materials, lighting, and atmosphere as one coherent room or location.',
      'Prefer a wide establishing view that shows the whole space, not a cropped prop study.',
    ],
    meshPromptLines: (brief, name) => [
      `Game-ready 3D environment for: ${name}.`,
      String(brief?.description || '').trim(),
      brief?.settingId === 'outdoor'
        ? 'Outdoor / exterior location with readable scale and coherent materials.'
        : 'Interior room or location with readable architecture and coherent materials.',
      'Prefer a complete space piece suitable for placement in a game level.',
    ],
  },
  [PROP_WIZARD_ID]: {
    id: PROP_WIZARD_ID,
    title: 'Prop',
    navBlurb: 'Prop concept → 3D model reference → mesh (step spend; no auto-pay)',
    sourceTag: 'prop-wizard',
    namePlaceholder: 'Crate, lantern, throne chair…',
    descriptionPlaceholder: 'Silhouette, materials, size relative to a person, gameplay use…',
    briefBlurb: 'Name the prop and describe how it should look and read in-game.',
    conceptBlurb: 'Seed OpenArt with a Prop / 3D Model Reference style concept. You Estimate / Generate there.',
    meshBlurb: 'Seed Meshy, Tripo, or Tripo Studio from the concept image. You Estimate / Generate there.',
    assembleBlurb: 'Import the mesh into Project Content and place it in a Level (no paid call).',
    assembleChecklist: [
      'Import or Accept the mesh into Project Content when the job finishes.',
      'Open Level — drag the mesh in, or place from Content Browser.',
      'Assign materials / collision in Details as needed (no AI spend).',
    ],
    conceptTemplateId: () => 'prop',
    conceptExtraLines: (brief, name) => [
      `Prop: ${name}.`,
      String(brief?.description || '').trim(),
      'Isolated gameplay or set-dressing prop for Image-to-3D.',
      'Prefer a clear three-quarter view of the complete object on a plain neutral background.',
      'Exclude hands, characters, furniture, and environment scenery.',
    ],
    meshPromptLines: (brief, name) => [
      `Game-ready 3D prop: ${name}.`,
      String(brief?.description || '').trim(),
      'Isolated object, clear silhouette, even lighting, production-ready topology.',
      'Suitable for Image-to-3D / text-to-3D import into a game level.',
    ],
    defaultMeshProviderId: 'meshy',
  },
  [CHARACTER_WIZARD_ID]: {
    id: CHARACTER_WIZARD_ID,
    title: 'Character',
    navBlurb: 'Character concept → 3D → Characters workspace (step spend; no auto-pay)',
    sourceTag: 'character-wizard',
    namePlaceholder: 'Guard captain, goblin scout, merchant…',
    descriptionPlaceholder: 'Species, costume, proportions, weapons, mood, Age (Adult / Teen / Child)…',
    briefBlurb: 'Name the character and describe costume, proportions, and role.',
    conceptBlurb: 'Seed OpenArt with a Character design-reference prompt. You Estimate / Generate there.',
    meshBlurb: 'Seed Meshy, Tripo, or Tripo Studio (Character category). You Estimate / Generate there.',
    assembleBlurb: 'Import the mesh and open Characters for rig / preview (no paid call from this wizard).',
    assembleChecklist: [
      'Import or Accept the character mesh when the job finishes (Category Character for height / facing).',
      'Open Characters — pick the mesh, check Age / measuring rig.',
      'Optional: Auto-rig / Animation later (separate Estimate / Generate on those providers).',
    ],
    conceptTemplateId: () => 'character',
    conceptExtraLines: (brief, name) => [
      `Character: ${name}.`,
      String(brief?.description || '').trim(),
      'Full-body character design reference for game production.',
      'Clear readable pose, even lighting, plain neutral background.',
      'Exclude environment scenery and multi-character crowds.',
    ],
    meshPromptLines: (brief, name) => [
      `Game-ready 3D character: ${name}.`,
      String(brief?.description || '').trim(),
      'Full-body figure suitable for Character category Image-to-3D / text-to-3D.',
      'Prefer a clean T-pose or A-pose when the provider supports pose.',
    ],
    defaultMeshProviderId: 'meshy',
  },
});

export function listAssetWizardIds() {
  return Object.keys(ASSET_WIZARD_KINDS);
}

export function isAssetWizardId(id) {
  return Boolean(ASSET_WIZARD_KINDS[id]);
}

export function getAssetWizardKind(id) {
  return ASSET_WIZARD_KINDS[id] || null;
}

export function getWizardSetting(kind, settingId) {
  const options = kind?.settingOptions;
  if (!options?.length) return null;
  return options.find((o) => o.id === settingId) || options[0];
}

export function composeWizardConceptPrompt(wizardId, brief = {}) {
  const kind = getAssetWizardKind(wizardId);
  if (!kind) {
    return { promptText: '', templateId: 'other', notes: [], source: 'template', assetCategory: 'other' };
  }
  const name = String(brief.title || '').trim() || `Unnamed ${kind.title.toLowerCase()}`;
  const templateId = kind.conceptTemplateId(brief);
  const body = kind.conceptExtraLines(brief, name).filter(Boolean).join(' ');
  return composeTemplateAssetPrompt({
    templateId,
    assetCategory: templateId,
    instruction: body,
    includeTiling: false,
  });
}

export async function seedWizardConceptStep(wizardId, brief = {}) {
  const kind = getAssetWizardKind(wizardId);
  if (!kind) throw new Error('Unknown wizard.');
  const composed = composeWizardConceptPrompt(wizardId, brief);
  const templateId = kind.conceptTemplateId(brief);
  const name = String(brief.title || '').trim() || null;
  setSelectedPromptTemplateId(templateId);
  setGenerationOrigin({
    promptTemplateId: templateId,
    assetCategory: templateId,
    finalPrompt: composed.promptText,
    source: kind.sourceTag,
    locationTitle: name,
  });
  selectAiProvider('openart');
  await openArtApplySeed({
    prompt: composed.promptText,
    mode: 'text2image',
  });
  return { providerId: 'openart', prompt: composed.promptText, templateId };
}

export async function seedWizardMeshStep(wizardId, opts = {}) {
  const kind = getAssetWizardKind(wizardId);
  if (!kind) throw new Error('Unknown wizard.');
  const providerId = String(opts.meshProviderId || kind.defaultMeshProviderId || 'meshy');
  const provider = getAiProvider(providerId);
  if (!provider || provider.status === 'coming_soon') {
    throw new Error(`${provider?.name || providerId} is not available yet.`);
  }
  const name = String(opts.title || '').trim() || kind.title;
  const prompt = kind.meshPromptLines(opts, name).filter(Boolean).join(' ');
  const templateId = kind.conceptTemplateId(opts);

  setGenerationOrigin({
    promptTemplateId: templateId,
    assetCategory: templateId,
    finalPrompt: prompt,
    source: kind.sourceTag,
    locationTitle: name,
    meshProviderId: providerId,
  });
  selectAiProvider(providerId);

  if (providerId === 'meshy') {
    meshyApplySeed({
      reference: opts.reference || null,
      settings: opts.meshySettings || null,
      provenance: {
        source: kind.sourceTag,
        locationTitle: name,
      },
    });
  } else if (providerId === 'tripo') {
    tripoSetPrompt(prompt);
  }
  return { providerId, prompt };
}

/* —— Back-compat aliases for the Room / Location wizard —— */

export const ENVIRONMENT_WIZARD_STEPS = ASSET_WIZARD_STEPS;
export const ENVIRONMENT_MESH_PROVIDERS = ASSET_WIZARD_MESH_PROVIDERS;
export const ENVIRONMENT_SETTING_OPTIONS = ASSET_WIZARD_KINDS[ENVIRONMENT_WIZARD_ID].settingOptions;

export function isEnvironmentWizardId(id) {
  return id === ENVIRONMENT_WIZARD_ID;
}

export function getEnvironmentSetting(settingId) {
  return getWizardSetting(ASSET_WIZARD_KINDS[ENVIRONMENT_WIZARD_ID], settingId)
    || ENVIRONMENT_SETTING_OPTIONS[0];
}

export function composeEnvironmentConceptPrompt(brief) {
  return composeWizardConceptPrompt(ENVIRONMENT_WIZARD_ID, brief);
}

export async function seedEnvironmentConceptStep(brief) {
  return seedWizardConceptStep(ENVIRONMENT_WIZARD_ID, brief);
}

export async function seedEnvironmentMeshStep(opts) {
  return seedWizardMeshStep(ENVIRONMENT_WIZARD_ID, opts);
}
