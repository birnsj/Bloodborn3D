/**
 * Local spend / credit tracking for Ask (OpenAI has no balance API for project keys).
 */
import { costUsdFromUsage } from '../../providers/openai/openaiModels.js';

export const ASK_SPEND_STORAGE_KEY = 'bloodbound.editor.askChatgpt.spend.v1';
export const ASK_SPEND_CHANGED_EVENT = 'bb:ask-chatgpt-spend';

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeAskSpend(raw = {}) {
  const spent = Number(raw.spentUsd);
  const loaded = Number(raw.creditLoadedUsd);
  return {
    spentUsd: Number.isFinite(spent) && spent > 0 ? Math.round(spent * 1e6) / 1e6 : 0,
    /** What you loaded on platform.openai.com — used to show “left”. */
    creditLoadedUsd: Number.isFinite(loaded) && loaded > 0
      ? Math.round(loaded * 100) / 100
      : null,
  };
}

export function loadAskSpend() {
  try {
    const raw = storage()?.getItem(ASK_SPEND_STORAGE_KEY);
    if (!raw) return normalizeAskSpend({});
    return normalizeAskSpend(JSON.parse(raw));
  } catch {
    return normalizeAskSpend({});
  }
}

export function persistAskSpend(partial) {
  const next = normalizeAskSpend({ ...loadAskSpend(), ...partial });
  try {
    storage()?.setItem(ASK_SPEND_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  try {
    window.dispatchEvent(new CustomEvent(ASK_SPEND_CHANGED_EVENT, { detail: next }));
  } catch {
    /* non-browser */
  }
  return next;
}

export function setAskCreditLoaded(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n <= 0) {
    return persistAskSpend({ creditLoadedUsd: null });
  }
  return persistAskSpend({ creditLoadedUsd: n });
}

export function recordAskUsageSpend(usage) {
  const add = costUsdFromUsage(usage);
  if (add <= 0) return loadAskSpend();
  const prev = loadAskSpend();
  return persistAskSpend({ spentUsd: prev.spentUsd + add });
}

export function askCreditLeftUsd(spend = loadAskSpend()) {
  if (spend.creditLoadedUsd == null) return null;
  return Math.max(0, Math.round((spend.creditLoadedUsd - spend.spentUsd) * 1e6) / 1e6);
}
