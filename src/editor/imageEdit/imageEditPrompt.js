/**
 * Prompt helpers for the Image Editor: resolve known provenance prompts and reverse-prompt via LLM vision.
 */
import { blobToDataUrl } from '../askChatgpt/askChatgptThread.js';
import { loadAiAuthoringPrefs } from '../aiAuthoring/aiAuthoringPrefs.js';
import { estimateAndChat } from '../../io/llmClient.js';
import {
  LLM_PROVIDER_LIST,
  LLM_PROVIDER_META,
  llmProviderSupportsVision,
  normalizeLlmProviderId,
} from '../../providers/llm/llmProviders.js';
import { OPENAI_ASK_MODEL } from '../../providers/openai/openaiModels.js';
import { getProjectArtState } from '../projectArt/projectArtStore.js';

export const REVERSE_PROMPT_SYSTEM = [
  'You write image-generation prompts for OpenArt, OpenAI image models, Flux, Meshy, and Tripo.',
  'Given an image, reply with one detailed English prompt that could recreate a similar image.',
  'Include subject, composition, lighting, materials, style, and mood when visible.',
  'Do not use markdown, quotes, labels, or preamble — reply with only the prompt text.',
].join(' ');

/** Vision providers that can reverse-prompt an image. */
export function reversePromptProviders() {
  return LLM_PROVIDER_LIST
    .filter((id) => llmProviderSupportsVision(id))
    .map((id) => ({
      id,
      label: LLM_PROVIDER_META[id]?.label || id,
    }));
}

export function resolveReversePromptProvider(preferred) {
  const prefs = loadAiAuthoringPrefs();
  const id = normalizeLlmProviderId(preferred || prefs.provider, 'openai');
  if (llmProviderSupportsVision(id)) return id;
  return 'openai';
}

/** Prompt to carry into OpenArt / Meshy / Tripo: reverse text first, then the original. */
export function promptForGenerationHandoff(source, reverseText = '') {
  const reverse = String(reverseText || '').trim();
  if (reverse) return reverse;
  return resolveOriginalPrompt(source);
}

/** Best-known original / submitted prompt for the picture currently in the Image Editor. */
export function resolveOriginalPrompt(source) {
  if (!source || typeof source !== 'object') return '';
  const stamped = String(
    source.originalGenerationPrompt
      || source.generationPrompt
      || source.provenanceFinalPrompt
      || '',
  ).trim();
  if (stamped) return stamped;
  if (source.origin === 'projectArt' && source.itemId) {
    const item = getProjectArtState().library?.items?.find((it) => it.id === source.itemId);
    if (item) {
      const prov = item.provenance && typeof item.provenance === 'object' ? item.provenance : {};
      return String(
        item.originalGenerationPrompt || prov.finalPrompt || item.generationPrompt || '',
      ).trim();
    }
  }
  return '';
}

/**
 * Prompt fields to stamp onto a newly saved copy (Project Art item or texture meta).
 * Keeps the original when known; working copy falls back to the original.
 */
export function promptFieldsForSave(source) {
  const original = resolveOriginalPrompt(source);
  const working = String(source?.generationPrompt || original || '').trim();
  return {
    generationPrompt: working,
    originalGenerationPrompt: original,
  };
}

export async function blobToVisionImage(blob) {
  const dataUrl = await blobToDataUrl(blob);
  if (!String(dataUrl).startsWith('data:image/')) {
    throw new Error('That file is not a usable image for reverse prompt');
  }
  return { mime: blob?.type || 'image/png', dataUrl };
}

export async function urlToVisionImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the image (${res.status})`);
  return blobToVisionImage(await res.blob());
}

/**
 * Vision reverse-prompt on OpenAI or a local vision model.
 * Reverse prompt click is the spend confirm (same pattern as Ask / AI Authoring).
 */
export async function reversePromptFromVisionImage(image, { provider: providerOverride } = {}) {
  const prefs = loadAiAuthoringPrefs();
  const provider = resolveReversePromptProvider(providerOverride || prefs.provider);
  if (!llmProviderSupportsVision(provider)) {
    const err = new Error(
      'Reverse prompt needs a vision model. Edit → Settings → Local AI / Ask and select OpenAI or a local vision model.',
    );
    err.code = 'VISION_NEEDS_MODEL';
    throw err;
  }
  const prefsProvider = normalizeLlmProviderId(prefs.provider, 'openai');
  const model = prefsProvider === provider
    ? prefs.model
    : (provider === 'openai' ? OPENAI_ASK_MODEL : '');
  if (!model) {
    const err = new Error(
      provider === 'openai'
        ? 'Select an OpenAI model under Edit → Settings before reverse prompting.'
        : 'Select a local vision model under Edit → Settings → Local AI before reverse prompting.',
    );
    err.code = 'NO_MODEL';
    throw err;
  }
  if (!image?.dataUrl) {
    const err = new Error('That file is not a usable image for reverse prompt');
    err.code = 'NO_IMAGE';
    throw err;
  }
  const { chat } = await estimateAndChat({
    provider,
    model,
    systemPrompt: REVERSE_PROMPT_SYSTEM,
    messages: [{ role: 'user', content: 'Write a generation prompt for this image.' }],
    images: [image],
    imageCount: 1,
  });
  const reply = String(chat?.reply || '').trim();
  if (!reply) throw new Error('The model returned an empty prompt');
  return reply;
}

export async function reversePromptFromImageUrl(imageUrl, opts = {}) {
  return reversePromptFromVisionImage(await urlToVisionImage(imageUrl), opts);
}
