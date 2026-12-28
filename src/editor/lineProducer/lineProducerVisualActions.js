/**
 * Explicit Line Producer visual identification. The Identify click is the spend gate.
 * Suggestions stay in memory. Nothing is written to the registry.
 */
import { estimateAndChat, fetchLlmStatus, fetchLlmVisionCapability } from '../../io/llmClient.js';
import { isLocalLlmProvider } from '../../providers/llm/llmProviders.js';
import {
  OPENAI_ASK_PRICING,
  estimateAskCostUsd,
  formatAskCostUsd,
  openAiAskPriceKnown,
} from '../../providers/openai/openaiModels.js';
import {
  applyLineProducerVisualSuggestions,
  buildLineProducerVisualMessages,
  chunkLineProducerVisualRows,
  lineProducerVisualPreview,
  lineProducerVisualTargets,
  parseLineProducerVisualReply,
} from '../../assets/lineProducerVisual.js';
import { LINE_PRODUCER_AI_TIMEOUT_MS } from './lineProducerAiActions.js';
import { loadLineProducerVisualImage } from './lineProducerVisualPreview.js';

export const LINE_PRODUCER_VISUAL_TIMEOUT_MS = LINE_PRODUCER_AI_TIMEOUT_MS;

const PROVIDER_WIDE_CODES = new Set(['NO_API_KEY', 'AUTH', 'VISION_NEEDS_MODEL', 'NO_MODEL', 'APPROVAL_REQUIRED']);

const visionListeners = new Set();
let visionSnapshot = {
  provider: '',
  model: '',
  local: false,
  supportsVision: false,
  reason: 'Checking whether the selected model can see images.',
};

function emitVisionTarget() {
  for (const listener of visionListeners) listener();
}

export function subscribeVisualTarget(listener) {
  visionListeners.add(listener);
  return () => visionListeners.delete(listener);
}

export function getVisualTargetSnapshot() {
  return visionSnapshot;
}

export async function refreshVisualTarget() {
  try {
    visionSnapshot = await currentVisualTarget();
  } catch (err) {
    visionSnapshot = {
      provider: '',
      model: '',
      local: false,
      supportsVision: false,
      reason: err?.message || 'Could not check whether the selected model can see images.',
    };
  }
  emitVisionTarget();
  return visionSnapshot;
}

export async function currentVisualTarget() {
  const status = await fetchLlmStatus();
  const provider = status?.prefs?.provider || 'openai';
  const model = String(status?.prefs?.model || '').trim();
  const local = isLocalLlmProvider(provider);
  if (!model) {
    return {
      provider,
      model: '',
      local,
      supportsVision: false,
      reason: local
        ? 'Select a local vision model under Edit → Settings → Local AI.'
        : 'Select a chat model under Edit → Settings.',
    };
  }
  const capability = await fetchLlmVisionCapability({ provider, model });
  return {
    provider,
    model,
    local,
    supportsVision: capability?.supportsVision === true,
    reason: capability?.reason || (capability?.supportsVision === true
      ? ''
      : `${model} cannot see images.`),
  };
}

/** Cost of one image request from the messages actually sent, or null when the price is unknown. */
function requestCostUsd(messages, imageCount = 1) {
  let chars = 0;
  for (const msg of messages || []) {
    chars += String(msg?.content ?? '').length + String(msg?.role ?? '').length + 4;
  }
  const inputTokens = Math.max(1, Math.ceil(chars / 4)) + imageCount * OPENAI_ASK_PRICING.imageTokens;
  return estimateAskCostUsd({ inputTokens, outputTokens: OPENAI_ASK_PRICING.assumedOutputTokens });
}

/**
 * Pre-click estimate for the rows that will be submitted.
 * Local is $0. Only gpt-4o-mini has a documented price; other cloud models report unknown.
 */
export function lineProducerVisualCostLabel({
  local,
  model,
  rows = [],
  rules = null,
  registryAssets = [],
  materialDefs = {},
} = {}) {
  const count = rows.length;
  if (!count) return '';
  if (local) return '$0 / Local';
  if (!openAiAskPriceKnown(model)) return `Cost cannot be estimated for ${model || 'this model'}.`;
  let usd = 0;
  for (const row of rows) {
    const { messages } = buildLineProducerVisualMessages([row], rules, { registryAssets, materialDefs });
    usd += requestCostUsd(messages, 1);
  }
  usd = Math.round(usd * 1e6) / 1e6;
  return `${formatAskCostUsd(usd)} estimated for ${count} image${count === 1 ? '' : 's'}, using the ${model} price table.`;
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

function sameTarget(shown, live) {
  return Boolean(shown?.provider && shown?.model)
    && shown.provider === live.provider
    && shown.model === live.model;
}

/**
 * @returns {Promise<{ generated: Record<string, object>, errors: string[], costLabel: string, count: number, cancelled: boolean, timedOut: boolean }>}
 */
export async function requestLineProducerVisualSuggestions({
  rows,
  rules,
  proposals,
  registryAssets,
  materialDefs = {},
  prefabDefs = {},
  registry = null,
  ids = null,
  replaceManual = false,
  scope = 'review',
  signal = null,
  timeoutMs = null,
  onProgress = null,
  onBatch = null,
  shouldApply = null,
  shownTarget = null,
  liveRow = null,
  loadPreview = loadLineProducerVisualImage,
} = {}) {
  const targets = lineProducerVisualTargets(rows, rules, proposals, {
    ids,
    replaceManual,
    scope,
    materialDefs,
    prefabDefs,
    registry,
  });
  if (!targets.length) {
    return {
      generated: {},
      errors: ['No eligible visual assets were selected for identification.'],
      costLabel: '',
      count: 0,
      cancelled: false,
      timedOut: false,
    };
  }
  const target = await currentVisualTarget();
  if (shownTarget && !sameTarget(shownTarget, target)) {
    return {
      generated: {},
      errors: ['The selected provider or model changed. Check the model shown, then identify again.'],
      costLabel: '',
      count: 0,
      cancelled: false,
      timedOut: false,
    };
  }
  if (!target.supportsVision) {
    return {
      generated: {},
      errors: [target.reason || 'The selected model cannot see images.'],
      costLabel: '',
      count: 0,
      cancelled: false,
      timedOut: false,
    };
  }
  const limit = timeoutMs || (target.local ? LINE_PRODUCER_VISUAL_TIMEOUT_MS.local : LINE_PRODUCER_VISUAL_TIMEOUT_MS.remote);
  const errors = [];
  const generated = {};
  const costArgs = { local: target.local, model: target.model, rules, registryAssets, materialDefs };
  let costLabel = lineProducerVisualCostLabel({ ...costArgs, rows: targets });
  let spentUsd = 0;
  let submitted = 0;
  let completed = 0;
  const chunks = chunkLineProducerVisualRows(targets);
  onProgress?.({ completed: 0, remaining: targets.length, total: targets.length });

  const finish = (extra) => ({
    generated,
    errors,
    costLabel: submitted && !target.local
      ? (openAiAskPriceKnown(target.model)
        ? `${formatAskCostUsd(Math.round(spentUsd * 1e6) / 1e6)} estimated for ${submitted} submitted image${submitted === 1 ? '' : 's'}.`
        : `Cost cannot be estimated for ${target.model}.`)
      : costLabel,
    count: Object.keys(generated).length,
    cancelled: false,
    timedOut: false,
    ...extra,
  });

  for (const chunk of chunks) {
    if (signal?.aborted || shouldApply?.() === false) {
      errors.push('Visual identification was cancelled.');
      return finish({ cancelled: true });
    }
    const row = chunk[0];
    const previewInfo = lineProducerVisualPreview(row, { materialDefs, prefabDefs, registry });
    let image = null;
    const timed = requestSignal(signal, limit);
    try {
      try {
        image = await loadPreview(row, {
          materialDefs,
          prefabDefs,
          registry,
          signal: timed.signal,
        });
      } catch (err) {
        if (timed.timedOut() || signal?.aborted || isAbortError(err)) throw err;
        errors.push(`${row.name || row.id}: ${err?.message || 'the preview failed to load.'}`);
        continue;
      }
      if (!image?.dataUrl) {
        errors.push(`${row.name || row.id}: the preview was missing or failed to load.`);
        continue;
      }
      const { messages } = buildLineProducerVisualMessages(chunk, rules, { registryAssets, materialDefs });
      let chat;
      try {
        const sent = await estimateAndChat({
          provider: target.provider,
          model: target.model,
          messages,
          images: [{ mime: image.mime || 'image/jpeg', dataUrl: image.dataUrl }],
          imageCount: 1,
          systemPrompt: messages[0].content,
          signal: timed.signal,
        });
        chat = sent.chat;
        submitted += 1;
        if (!target.local && openAiAskPriceKnown(target.model)) spentUsd += requestCostUsd(messages, 1);
      } catch (err) {
        if (timed.timedOut() || signal?.aborted || isAbortError(err) || PROVIDER_WIDE_CODES.has(err?.code)) throw err;
        errors.push(`${row.name || row.id}: ${err?.message || 'Could not identify this asset visually.'}`);
        continue;
      } finally {
        image = null;
      }
      if (signal?.aborted || shouldApply?.() === false) {
        errors.push('Visual identification was cancelled.');
        return finish({ cancelled: true });
      }
      const live = liveRow?.(row.id);
      if (live && (live.name !== row.name || live.folder !== row.folder)) {
        errors.push(`${row.name || row.id}: the asset changed before the visual reply arrived.`);
        continue;
      }
      const parsed = parseLineProducerVisualReply(chat?.reply || '', chunk, rules);
      errors.push(...parsed.errors);
      const batch = applyLineProducerVisualSuggestions(live ? [live] : rows, rules, {
        suggestions: parsed.suggestions,
        registryAssets,
        proposals: { ...proposals, ...generated },
        replaceManual,
        previewById: {
          [row.id]: { url: previewInfo.url, source: previewInfo.source },
        },
      });
      Object.assign(generated, batch);
      if (Object.keys(batch).length) onBatch?.(batch);
    } catch (err) {
      image = null;
      if (timed.timedOut()) {
        errors.push(`The vision request timed out after ${Math.round(limit / 1000)}s. Local models can take longer on a cold start.`);
        return finish({ timedOut: true });
      }
      if (signal?.aborted || isAbortError(err)) {
        errors.push('Visual identification was cancelled.');
        return finish({ cancelled: true });
      }
      errors.push(err?.message || 'Could not identify this asset visually.');
      return finish({});
    } finally {
      timed.cleanup();
      completed += chunk.length;
      onProgress?.({
        completed,
        remaining: Math.max(0, targets.length - completed),
        total: targets.length,
      });
    }
  }

  return finish({});
}
