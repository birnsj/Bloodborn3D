/**
 * Whiteboard AI text purposes (Object List, …) via LLM — Generate click = spend confirm.
 */

import { estimateAndChat } from '../../io/llmClient.js';
import { isLocalLlmProvider, llmProviderSupportsVision } from '../../providers/llm/llmProviders.js';
import { loadAiAuthoringPrefs } from '../aiAuthoring/aiAuthoringPrefs.js';
import { recordAskUsageSpend } from '../askChatgpt/askChatgptSpend.js';
import { urlToVisionImage } from '../imageEdit/imageEditPrompt.js';
import { isCanvasTextPurpose } from './canvasPromptCompose.js';
import { resolveCanvasImageUrl } from './canvasPromptRefs.js';

export const CANVAS_OBJECT_LIST_SYSTEM = [
  'You help game designers build production object lists for concept art and Image-to-3D.',
  'Given a short brief and optional reference image(s), reply with a clean list of named props / objects.',
  'One item per line. Short concrete names (e.g. "wooden crate", "oil lantern") — no numbering, bullets, markdown, or preamble.',
  'Prefer 6–16 items unless the brief asks for fewer or more. Deduplicate. No full sentences.',
  'If images are attached, list readable objects from them and sensible extras that fit the same setting.',
].join(' ');

/**
 * @param {string} purposeId
 * @returns {string}
 */
export function systemPromptForCanvasTextPurpose(purposeId) {
  if (String(purposeId || '') === 'object_list') return CANVAS_OBJECT_LIST_SYSTEM;
  return CANVAS_OBJECT_LIST_SYSTEM;
}

/**
 * User message for a text purpose generate.
 * @param {{ purposeId?: string, text?: string, hasImages?: boolean }} opts
 */
export function buildCanvasTextUserMessage({
  purposeId = 'object_list',
  text = '',
  hasImages = false,
} = {}) {
  const brief = String(text || '').trim();
  const lines = [
    `Purpose: Object List (${purposeId}).`,
    brief
      ? `Brief:\n${brief}`
      : 'Brief: (none — invent a coherent prop list from the image(s).)',
  ];
  if (hasImages) {
    lines.push('Reference image(s) attached — use them when naming objects.');
  }
  lines.push('Reply with the object list only.');
  return lines.join('\n');
}

/**
 * Load linked board images as vision payloads (skips failures).
 * @param {object[]} imageItems
 * @param {object|null} registry
 * @param {number} [maxImages]
 */
export async function linkedCanvasImagesToVision(imageItems, registry = null, maxImages = 4) {
  const images = Array.isArray(imageItems) ? imageItems.filter((i) => i?.type === 'image') : [];
  const out = [];
  for (const item of images.slice(0, Math.max(0, maxImages))) {
    const resolved = resolveCanvasImageUrl(item, registry);
    if (!resolved?.url) continue;
    try {
      out.push(await urlToVisionImage(resolved.url));
    } catch {
      /* skip unloadable cards */
    }
  }
  return out;
}

/**
 * Run Object List (text) generate. Generate click is the spend confirm.
 * @param {{
 *   purposeId?: string,
 *   text?: string,
 *   linkedImages?: object[],
 *   registry?: object | null,
 * }} opts
 * @returns {Promise<{ reply: string, provider: string, model: string, usage: object|null }>}
 */
export async function generateCanvasTextPrompt({
  purposeId = 'object_list',
  text = '',
  linkedImages = [],
  registry = null,
} = {}) {
  if (!isCanvasTextPurpose(purposeId)) {
    const err = new Error('That For purpose is not a text / list job.');
    err.code = 'NOT_TEXT_PURPOSE';
    throw err;
  }
  const prefs = loadAiAuthoringPrefs();
  const provider = prefs.provider || 'openai';
  const local = isLocalLlmProvider(provider);
  const userText = String(text || '').trim();
  const wantsVision = Boolean(linkedImages?.length) && llmProviderSupportsVision(provider);
  if (linkedImages?.length && !wantsVision && !userText) {
    const err = new Error(
      'Linked images need a vision model. Edit → Settings → Local AI / Ask and select OpenAI or a local vision model, or type a brief.',
    );
    err.code = 'VISION_NEEDS_MODEL';
    throw err;
  }
  if (!prefs.model) {
    const err = new Error(
      local
        ? 'Select a local model under Edit → Settings → Local AI before generating.'
        : 'Select an OpenAI model under Edit → Settings before generating.',
    );
    err.code = 'NO_MODEL';
    throw err;
  }
  const vision = wantsVision
    ? await linkedCanvasImagesToVision(linkedImages, registry)
    : [];
  if (!userText && !vision.length) {
    const err = new Error('Enter a brief or link an image first.');
    err.code = 'EMPTY';
    throw err;
  }

  const ask = (images) => estimateAndChat({
    provider,
    model: prefs.model,
    systemPrompt: systemPromptForCanvasTextPurpose(purposeId),
    messages: [{
      role: 'user',
      content: buildCanvasTextUserMessage({
        purposeId,
        text: userText,
        hasImages: images.length > 0,
      }),
    }],
    images,
    imageCount: images.length,
  });
  const { chat } = await ask(vision).catch((err) => {
    // A local model without vision can still work from the typed brief.
    if (err?.code !== 'VISION_NEEDS_MODEL' || !userText) throw err;
    return ask([]);
  });

  const reply = String(chat?.reply || '').trim();
  if (!reply) throw new Error('The model returned an empty list');
  if (chat?.usage && !local) recordAskUsageSpend(chat.usage);

  return {
    reply,
    provider,
    model: prefs.model,
    usage: chat?.usage || null,
  };
}
