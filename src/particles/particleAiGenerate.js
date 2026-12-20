/**
 * Browser-side NL particle generation using the LLM estimate → approve gate.
 * Never spends without confirmSpend: true.
 */
import { chatLlm, estimateLlmChat } from '../io/llmClient.js';
import { loadLlmBrowserPrefs } from '../providers/llm/llmBrowserPrefs.js';
import {
  buildParticleAiMessages,
  particleDefinitionFromAiResponse,
} from './particleAiPrompt.js';

/**
 * @param {{
 *   prompt: string,
 *   textureIds?: string[],
 *   spriteSheets?: Record<string, object>,
 *   sampleSummaries?: object[],
 *   currentEffect?: object|null,
 *   refine?: boolean,
 *   estimateOnly?: boolean,
 *   confirmSpend?: boolean,
 *   estimateId?: string,
 *   provider?: string,
 *   model?: string,
 *   fetchEstimate?: typeof estimateLlmChat,
 *   fetchChat?: typeof chatLlm,
 * }} opts
 */
export async function generateParticleEffectFromPrompt(opts = {}) {
  const prefs = loadLlmBrowserPrefs();
  const {
    prompt,
    textureIds,
    spriteSheets = {},
    sampleSummaries,
    currentEffect = null,
    refine = false,
    estimateOnly = false,
    confirmSpend = false,
    estimateId = null,
    provider = prefs.provider,
    model = prefs.model,
    fetchEstimate = estimateLlmChat,
    fetchChat = chatLlm,
  } = opts;

  const messages = buildParticleAiMessages({
    prompt,
    textureIds,
    spriteSheets,
    sampleSummaries,
    currentEffect,
    refine,
  });

  if (!estimateId) {
    const estimate = await fetchEstimate({ messages, provider, model });
    if (estimateOnly || confirmSpend !== true) {
      return {
        status: 'estimate',
        estimateId: estimate.estimateId,
        estimate,
        messages,
      };
    }
  }

  if (confirmSpend !== true) {
    const err = new Error('Particle AI generation requires confirmSpend: true after Estimate');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }

  const id = estimateId || (await fetchEstimate({ messages, provider, model })).estimateId;
  const chat = await fetchChat({ estimateId: id, confirmSpend: true });
  const text = chat?.reply
    || chat?.message?.content
    || chat?.content
    || chat?.text
    || '';
  const definition = particleDefinitionFromAiResponse(text, {
    preserveId: currentEffect?.id || null,
    locksFrom: refine ? currentEffect : null,
    spriteSheets,
  });
  return {
    status: 'generated',
    estimateId: id,
    definition,
    rawText: text,
  };
}
