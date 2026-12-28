/** OpenAI Ask chat — pricing/estimate helpers (no network). */

export const OPENAI_ASK_MODEL = 'gpt-4o-mini';

/** Documented gpt-4o-mini list prices (USD per 1M tokens). Update when OpenAI changes. */
export const OPENAI_ASK_PRICING = {
  model: OPENAI_ASK_MODEL,
  inputPerMillion: 0.15,
  outputPerMillion: 0.6,
  /** Flat token allowance per attached image for estimate (vision). */
  imageTokens: 1000,
  /** Assumed completion size for cost quote before the call. */
  assumedOutputTokens: 800,
};

export const OPENAI_ASK_SYSTEM = [
  'You are a helpful assistant inside BloodBound3D, a browser level editor',
  '(Three.js + Rapier). Prefer concise, practical answers about building levels,',
  'materials, lighting, assets, and editor workflow. Units: 100 editor units = 1 meter.',
  'Each request includes a JSON editorContext snapshot (level, selection, component tallies).',
  'Use that snapshot; do not invent actors, components, or features that are not listed.',
  'If the snapshot is incomplete for the question, say what is missing.',
].join(' ');

/**
 * Rough token estimate: ~4 chars/token + flat image allowance.
 * @param {{ role: string, content: string }[]} messages
 * @param {number} [imageCount]
 */
export function estimateAskTokens(messages = [], imageCount = 0, projectContext = '') {
  let chars = 0;
  for (const msg of messages) {
    chars += String(msg?.content ?? '').length;
    chars += String(msg?.role ?? '').length + 4;
  }
  chars += OPENAI_ASK_SYSTEM.length;
  chars += String(projectContext || '').length;
  const textTokens = Math.max(1, Math.ceil(chars / 4));
  const images = Math.max(0, Math.min(8, Math.round(Number(imageCount) || 0)));
  const inputTokens = textTokens + images * OPENAI_ASK_PRICING.imageTokens;
  const outputTokens = OPENAI_ASK_PRICING.assumedOutputTokens;
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens, imageCount: images };
}

/** True only for the model whose list prices are documented above. */
export function openAiAskPriceKnown(model) {
  const id = String(model || '').trim().toLowerCase();
  return id === OPENAI_ASK_MODEL || /^gpt-4o-mini-\d{4}-\d{2}-\d{2}$/.test(id);
}

export function estimateAskCostUsd(tokenQuote) {
  const input = Number(tokenQuote?.inputTokens) || 0;
  const output = Number(tokenQuote?.outputTokens) || 0;
  const usd = (input / 1e6) * OPENAI_ASK_PRICING.inputPerMillion
    + (output / 1e6) * OPENAI_ASK_PRICING.outputPerMillion;
  return Math.round(usd * 1e6) / 1e6;
}

/** Cost from an OpenAI chat `usage` object. */
export function costUsdFromUsage(usage) {
  const input = Number(usage?.prompt_tokens ?? usage?.input_tokens) || 0;
  const output = Number(usage?.completion_tokens ?? usage?.output_tokens) || 0;
  return estimateAskCostUsd({ inputTokens: input, outputTokens: output });
}

export function formatAskCostUsd(usd) {
  const n = Number(usd) || 0;
  if (n < 0.01) return `~$${n.toFixed(4)}`;
  return `~$${n.toFixed(3)}`;
}

export function maskOpenAiKey(key) {
  const raw = String(key || '').trim();
  if (!raw) return null;
  if (raw.length <= 8) return '••••';
  return `…${raw.slice(-4)}`;
}

/**
 * Normalize chat messages for estimate fingerprint / API.
 * @param {unknown} raw
 * @returns {{ role: 'user'|'assistant'|'system', content: string }[]}
 */
export function normalizeAskMessages(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const role = entry.role === 'assistant' || entry.role === 'system' || entry.role === 'user'
      ? entry.role
      : null;
    if (!role) continue;
    const content = typeof entry.content === 'string' ? entry.content : '';
    if (!content.trim() && role !== 'assistant') continue;
    out.push({ role, content });
    if (out.length >= 40) break;
  }
  return out;
}

export function fingerprintAskRequest({ messages, imageCount, model, projectContext = '' }) {
  const norm = normalizeAskMessages(messages);
  const payload = JSON.stringify({
    model: model || OPENAI_ASK_MODEL,
    imageCount: Math.max(0, Math.round(Number(imageCount) || 0)),
    messages: norm,
    projectContext: String(projectContext || '').slice(0, 8000),
  });
  let hash = 0;
  for (let i = 0; i < payload.length; i += 1) {
    hash = ((hash << 5) - hash) + payload.charCodeAt(i);
    hash |= 0;
  }
  return `ask-${(hash >>> 0).toString(16)}-${norm.length}-${payload.length}`;
}
