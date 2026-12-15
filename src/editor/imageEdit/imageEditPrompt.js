/**
 * Prompt helpers for the Image Editor: resolve known provenance prompts and reverse-prompt via LLM vision.
 */
import { blobToDataUrl } from '../askChatgpt/askChatgptThread.js';
import { loadAiAuthoringPrefs } from '../aiAuthoring/aiAuthoringPrefs.js';
import { estimateAndChat } from '../../io/llmClient.js';
import { isLocalLlmProvider } from '../../providers/llm/llmProviders.js';
import { getProjectArtState } from '../projectArt/projectArtStore.js';

export const REVERSE_PROMPT_SYSTEM = [
  'You write image-generation prompts for tools like Stable Diffusion, Flux, and OpenArt.',
  'Given an image, reply with one detailed English prompt that could recreate a similar image.',
  'Include subject, composition, lighting, materials, style, and mood when visible.',
  'Do not use markdown, quotes, labels, or preamble — reply with only the prompt text.',
].join(' ');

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

export async function urlToVisionImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the image (${res.status})`);
  const blob = await res.blob();
  const dataUrl = await blobToDataUrl(blob);
  if (!String(dataUrl).startsWith('data:image/')) {
    throw new Error('That file is not a usable image for reverse prompt');
  }
  const mime = blob.type || 'image/png';
  return { mime, dataUrl };
}

/**
 * OpenAI vision reverse-prompt. Local providers are not used (no vision attachment path).
 * Generate click is the spend confirm (same pattern as Ask / AI Authoring).
 */
export async function reversePromptFromImageUrl(imageUrl) {
  const prefs = loadAiAuthoringPrefs();
  const provider = prefs.provider || 'openai';
  if (isLocalLlmProvider(provider)) {
    const err = new Error(
      'Reverse prompt needs OpenAI vision. Edit → Settings → Local AI / Ask and select OpenAI.',
    );
    err.code = 'VISION_NEEDS_OPENAI';
    throw err;
  }
  if (!prefs.model) {
    const err = new Error('Select an OpenAI model under Edit → Settings before reverse prompting.');
    err.code = 'NO_MODEL';
    throw err;
  }
  const image = await urlToVisionImage(imageUrl);
  const { chat } = await estimateAndChat({
    provider,
    model: prefs.model,
    systemPrompt: REVERSE_PROMPT_SYSTEM,
    messages: [{ role: 'user', content: 'Write a generation prompt for this image.' }],
    images: [image],
    imageCount: 1,
  });
  const reply = String(chat?.reply || '').trim();
  if (!reply) throw new Error('The model returned an empty prompt');
  return reply;
}
