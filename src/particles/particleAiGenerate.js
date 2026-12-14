/**
 * Browser-side NL particle generation using the OpenAI Ask estimate → approve gate.
 * Never spends without confirmSpend: true.
 */
import { chatOpenAiAsk, estimateOpenAiAsk } from '../io/openaiClient.js';
import {
  buildParticleAiMessages,
  particleDefinitionFromAiResponse,
} from './particleAiPrompt.js';

/**
 * @param {{
 *   prompt: string,
 *   textureIds?: string[],
 *   sampleSummaries?: object[],
 *   currentEffect?: object|null,
 *   refine?: boolean,
 *   estimateOnly?: boolean,
 *   confirmSpend?: boolean,
 *   estimateId?: string,
 *   fetchEstimate?: typeof estimateOpenAiAsk,
 *   fetchChat?: typeof chatOpenAiAsk,
 * }} opts
 */
export async function generateParticleEffectFromPrompt(opts = {}) {
  const {
    prompt,
    textureIds,
    sampleSummaries,
    currentEffect = null,
    refine = false,
    estimateOnly = false,
    confirmSpend = false,
    estimateId = null,
    fetchEstimate = estimateOpenAiAsk,
    fetchChat = chatOpenAiAsk,
  } = opts;

  const messages = buildParticleAiMessages({
    prompt,
    textureIds,
    sampleSummaries,
    currentEffect,
    refine,
  });

  if (!estimateId) {
    const estimate = await fetchEstimate({ messages });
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

  const id = estimateId || (await fetchEstimate({ messages })).estimateId;
  const chat = await fetchChat({ estimateId: id, confirmSpend: true });
  const text = chat?.reply
    || chat?.message?.content
    || chat?.content
    || chat?.text
    || '';
  const definition = particleDefinitionFromAiResponse(text, {
    preserveId: currentEffect?.id || null,
    locksFrom: refine ? currentEffect : null,
  });
  return {
    status: 'generated',
    estimateId: id,
    definition,
    rawText: text,
  };
}
