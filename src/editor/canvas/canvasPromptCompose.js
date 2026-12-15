/**
 * Whiteboard prompt purposes → OpenArt template composition (no spend).
 * For-options depend on the selected generation provider.
 */
import { composeTemplateAssetPrompt, getPromptTemplate } from '../projectArt/promptTemplates.js';

/** @typedef {{ id: string, label: string, templateId: string, placeholder: string }} CanvasPromptPurpose */

/** Image / concept providers (OpenArt, ComfyUI soon). */
export const CANVAS_IMAGE_PROMPT_PURPOSES = Object.freeze([
  {
    id: 'object_list',
    label: 'Object List',
    templateId: 'object_list',
    placeholder: 'Tavern props, or: crate, lantern… (Generate expands via OpenAI)',
  },
  {
    id: 'model_3d_reference',
    label: '3D Model Reference',
    templateId: 'model_3d_reference',
    placeholder: 'Describe one prop for Image-to-3D…',
  },
  {
    id: 'prop',
    label: 'Prop',
    templateId: 'prop',
    placeholder: 'Describe a prop…',
  },
  {
    id: 'environment_concept',
    label: 'Environment (Interior)',
    templateId: 'environment_concept',
    placeholder: 'Describe an interior…',
  },
  {
    id: 'environment_concept_outdoor',
    label: 'Environment (Outdoor)',
    templateId: 'environment_concept_outdoor',
    placeholder: 'Describe an outdoor setting…',
  },
  {
    id: 'character',
    label: 'Character',
    templateId: 'character',
    placeholder: 'Describe a character…',
  },
  {
    id: 'other',
    label: 'Other',
    templateId: 'other',
    placeholder: 'Prompt…',
  },
]);

/**
 * Mesh category labels used when the API is Tripo / Meshy (same purpose ids as above).
 * Kept so older tests / callers can still import the short list if needed.
 */
export const CANVAS_MESH_PROMPT_PURPOSES = Object.freeze([
  CANVAS_IMAGE_PROMPT_PURPOSES.find((p) => p.id === 'character'),
  {
    id: 'prop',
    label: 'Object',
    templateId: 'prop',
    placeholder: 'Describe an object to model…',
  },
  CANVAS_IMAGE_PROMPT_PURPOSES.find((p) => p.id === 'other'),
].filter(Boolean));

/** @deprecated use purposesForProvider — full For list (does not shrink with API) */
export const CANVAS_PROMPT_PURPOSES = CANVAS_IMAGE_PROMPT_PURPOSES;

export const DEFAULT_CANVAS_PROMPT_PURPOSE = 'object_list';
export const DEFAULT_CANVAS_MESH_PURPOSE = 'prop';

/** OpenArt modes shown on the AI node. */
export const CANVAS_OPENART_MODES = Object.freeze([
  { id: 'text2image', label: 'Text to image' },
  { id: 'image2image', label: 'Image to image' },
]);

/** Tripo generation modes shown on the AI node. */
export const CANVAS_TRIPO_MODES = Object.freeze([
  { id: 'text-to-model', label: 'Text to 3D' },
  { id: 'image-to-model', label: 'Image to 3D' },
  { id: 'multiview-to-model', label: 'Multiview to 3D' },
]);

/**
 * For options stay the full concept list for every API so linking / switching
 * Tripo does not strip Object List, Environment, 3D Model Reference, etc.
 * @param {string} [_providerId]
 * @returns {readonly CanvasPromptPurpose[]}
 */
export function purposesForProvider(_providerId) {
  return CANVAS_IMAGE_PROMPT_PURPOSES;
}

/**
 * Text / list purposes use the LLM (OpenAI or local) on Generate — not OpenArt/Tripo seed.
 * Object List + Tripo/Meshy is a mesh batch source instead.
 * @param {string} purposeId
 * @param {string} [providerId]
 */
export function isCanvasTextPurpose(purposeId, providerId = 'openart') {
  if (String(purposeId || '').trim() !== 'object_list') return false;
  const api = String(providerId || '').trim();
  if (api === 'tripo' || api === 'meshy' || api === 'tripo-studio') return false;
  return true;
}

/** Mesh APIs that can run seamless Whiteboard 3D generate. */
export function isCanvasMeshProvider(providerId) {
  const id = String(providerId || '').trim();
  return id === 'tripo' || id === 'meshy';
}

/**
 * @param {string} purposeId
 * @param {string} [_providerId]
 * @returns {CanvasPromptPurpose}
 */
export function getCanvasPromptPurpose(purposeId, _providerId = 'openart') {
  const list = CANVAS_IMAGE_PROMPT_PURPOSES;
  const id = String(purposeId || '').trim();
  return list.find((p) => p.id === id)
    || list.find((p) => p.id === DEFAULT_CANVAS_PROMPT_PURPOSE)
    || list[0];
}

/**
 * Mode choices for the AI node (depends on API).
 * @param {string} providerId
 * @returns {readonly { id: string, label: string }[]}
 */
export function modesForProvider(providerId) {
  const id = String(providerId || '').trim();
  if (id === 'tripo' || id === 'tripo-studio') return CANVAS_TRIPO_MODES;
  if (id === 'meshy') {
    return Object.freeze([{ id: 'image-to-3d', label: 'Image to 3D' }]);
  }
  return CANVAS_OPENART_MODES;
}

/**
 * Default / preferred mode for a provider given linked image count.
 * @param {string} providerId
 * @param {number} linkedImageCount
 * @param {string} [currentModeId]
 */
export function resolveCanvasModeId(providerId, linkedImageCount = 0, currentModeId = '') {
  const modes = modesForProvider(providerId);
  const current = String(currentModeId || '').trim();
  if (current && modes.some((m) => m.id === current)) {
    // Prefer image modes when images are linked and the current mode is text-only.
    if (linkedImageCount > 0) {
      if (current === 'text2image') return 'image2image';
      if (current === 'text-to-model') {
        return linkedImageCount >= 2 ? 'multiview-to-model' : 'image-to-model';
      }
    }
    return current;
  }
  if (providerId === 'meshy') return 'image-to-3d';
  if (providerId === 'tripo' || providerId === 'tripo-studio') {
    if (linkedImageCount >= 2) return 'multiview-to-model';
    if (linkedImageCount >= 1) return 'image-to-model';
    return 'text-to-model';
  }
  return linkedImageCount > 0 ? 'image2image' : 'text2image';
}

/**
 * Split a freeform list (commas / newlines / semicolons) into named objects.
 * @param {string} text
 * @returns {string[]}
 */
export function parseObjectListItems(text) {
  return String(text || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Build the designer instruction passed into composeTemplateAssetPrompt.
 * Object List gets an explicit "include these on one sheet" line when items parse.
 * @param {string} purposeId
 * @param {string} userText
 * @param {string} [providerId]
 * @returns {string}
 */
export function normalizeCanvasPromptInstruction(purposeId, userText, providerId = 'openart') {
  const raw = String(userText || '').trim();
  const purpose = getCanvasPromptPurpose(purposeId, providerId);
  if (purpose.templateId !== 'object_list') return raw;
  if (!raw) return '';
  const items = parseObjectListItems(raw);
  if (items.length <= 1) {
    return items.length === 1
      ? `Include these objects as separate items on one sheet: ${items[0]}.`
      : raw;
  }
  return `Include these objects as separate items on one sheet: ${items.join(', ')}.`;
}

/**
 * Sticky body: purpose / provider header + composed prompt.
 * @param {{ purposeLabel: string, providerName: string, promptText: string, userText?: string }} opts
 */
export function formatPromptStickyText({
  purposeLabel,
  providerName,
  promptText,
  userText = '',
} = {}) {
  const header = `${String(purposeLabel || 'Prompt').trim()} · ${String(providerName || '').trim() || 'AI'}`;
  const body = String(promptText || userText || '').trim();
  return body ? `${header}\n\n${body}` : header;
}

/**
 * Compose the OpenArt-ready prompt for a Whiteboard purpose + user text.
 * @param {{ purposeId?: string, instruction?: string, providerId?: string }} [opts]
 * @returns {{
 *   purposeId: string,
 *   templateId: string,
 *   promptText: string,
 *   notes: string[],
 * }}
 */
export function composeCanvasPrompt({
  purposeId = DEFAULT_CANVAS_PROMPT_PURPOSE,
  instruction = '',
  providerId = 'openart',
} = {}) {
  const purpose = getCanvasPromptPurpose(purposeId, providerId);
  const templateId = getPromptTemplate(purpose.templateId) ? purpose.templateId : 'other';
  const normalized = normalizeCanvasPromptInstruction(purpose.id, instruction, providerId);
  const composed = composeTemplateAssetPrompt({
    templateId,
    instruction: normalized,
    includeTiling: false,
    tileHorizontal: false,
    tileVertical: false,
  });
  return {
    purposeId: purpose.id,
    templateId: composed.templateId || templateId,
    promptText: composed.promptText,
    notes: composed.notes || [],
  };
}
