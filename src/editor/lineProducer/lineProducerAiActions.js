/**
 * Explicit Line Producer AI suggestions. The Generate click is the spend gate.
 * Suggestions stay in memory. Nothing is written to the registry.
 */
import { estimateAndChat, fetchLlmStatus } from '../../io/llmClient.js';
import { isLocalLlmProvider } from '../../providers/llm/llmProviders.js';
import {
  applyLineProducerAiSuggestions,
  buildLineProducerAiMessages,
  chunkLineProducerAiRows,
  lineProducerAiTargets,
  parseLineProducerAiReply,
} from '../../assets/lineProducerAi.js';

export const LINE_PRODUCER_AI_TIMEOUT_MS = {
  local: 180_000,
  remote: 90_000,
};

async function currentChatTarget() {
  const status = await fetchLlmStatus();
  const provider = status?.prefs?.provider || 'openai';
  const model = String(status?.prefs?.model || '').trim();
  if (!model) {
    const err = new Error(isLocalLlmProvider(provider)
      ? 'Select a local model under Edit → Settings → Local AI before generating.'
      : 'Select a chat model under Edit → Settings before generating.');
    err.code = 'NO_MODEL';
    throw err;
  }
  return { provider, model, local: isLocalLlmProvider(provider) };
}

function isAbortError(err) {
  return err?.name === 'AbortError' || err?.code === 'ABORTED' || /cancel/i.test(String(err?.message || ''));
}

function requestSignal(signal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener?.('abort', onAbort);
    },
  };
}

/**
 * @returns {Promise<{ generated: Record<string, object>, errors: string[], costLabel: string, count: number, cancelled: boolean, timedOut: boolean }>}
 */
export async function requestLineProducerAiSuggestions({
  rows,
  rules,
  proposals,
  registryAssets,
  materialDefs = {},
  ids = null,
  replaceManual = false,
  scope = 'review',
  signal = null,
  timeoutMs = null,
  onProgress = null,
  onBatch = null,
  shouldApply = null,
} = {}) {
  const targets = lineProducerAiTargets(rows, rules, proposals, { ids, replaceManual, scope });
  if (!targets.length) {
    return {
      generated: {},
      errors: ['No eligible assets were selected for AI identification.'],
      costLabel: '',
      count: 0,
      cancelled: false,
      timedOut: false,
    };
  }
  const target = await currentChatTarget();
  const limit = timeoutMs || (target.local ? LINE_PRODUCER_AI_TIMEOUT_MS.local : LINE_PRODUCER_AI_TIMEOUT_MS.remote);
  const suggestions = {};
  const errors = [];
  const generated = {};
  let costLabel = target.local ? '$0 / Local' : '';
  let completed = 0;
  const chunks = chunkLineProducerAiRows(targets);
  onProgress?.({ completed: 0, remaining: targets.length, total: targets.length });

  for (const chunk of chunks) {
    if (signal?.aborted || shouldApply?.() === false) {
      return {
        generated,
        errors: [...errors, 'AI identification was cancelled.'],
        costLabel,
        count: Object.keys(generated).length,
        cancelled: true,
        timedOut: false,
      };
    }
    const { messages } = buildLineProducerAiMessages(chunk, rules, { registryAssets, materialDefs });
    const timed = requestSignal(signal, limit);
    try {
      const { estimate, chat } = await estimateAndChat({
        provider: target.provider,
        model: target.model,
        messages,
        imageCount: 0,
        systemPrompt: messages[0].content,
        signal: timed.signal,
      });
      if (signal?.aborted || shouldApply?.() === false) {
        return {
          generated,
          errors: [...errors, 'AI identification was cancelled.'],
          costLabel,
          count: Object.keys(generated).length,
          cancelled: true,
          timedOut: false,
        };
      }
      costLabel = estimate?.estimatedUsdLabel || costLabel;
      const parsed = parseLineProducerAiReply(chat?.reply || '', chunk, rules, {
        registryAssets,
        materialDefs,
      });
      Object.assign(suggestions, parsed.suggestions);
      errors.push(...parsed.errors);
      const batch = applyLineProducerAiSuggestions(rows, rules, {
        suggestions: parsed.suggestions,
        registryAssets,
        proposals: { ...proposals, ...generated },
        replaceManual,
      });
      Object.assign(generated, batch);
      if (Object.keys(batch).length) onBatch?.(batch);
    } catch (err) {
      if (timed.timedOut()) {
        errors.push(`The chat request timed out after ${Math.round(limit / 1000)}s. Local models can take longer on a cold start.`);
        return {
          generated,
          errors,
          costLabel,
          count: Object.keys(generated).length,
          cancelled: false,
          timedOut: true,
        };
      }
      if (signal?.aborted || isAbortError(err)) {
        return {
          generated,
          errors: [...errors, 'AI identification was cancelled.'],
          costLabel,
          count: Object.keys(generated).length,
          cancelled: true,
          timedOut: false,
        };
      }
      errors.push(err?.message || 'Could not get AI suggestions.');
      return {
        generated,
        errors,
        costLabel,
        count: Object.keys(generated).length,
        cancelled: false,
        timedOut: false,
      };
    } finally {
      timed.cleanup();
    }
    completed += chunk.length;
    onProgress?.({
      completed,
      remaining: Math.max(0, targets.length - completed),
      total: targets.length,
    });
  }

  return {
    generated,
    errors,
    costLabel,
    count: Object.keys(generated).length,
    cancelled: false,
    timedOut: false,
  };
}
