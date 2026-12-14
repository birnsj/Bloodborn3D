/**
 * Browser localStorage prefs for shared LLM provider + model (no React).
 */
import {
  LLM_PROVIDERS,
  normalizeLlmProviderId,
} from './llmProviders.js';
import { OPENAI_ASK_MODEL } from '../openai/openaiModels.js';

const STORAGE_KEY = 'bb.llm.prefs.v1';
const PROMPT_KEY = 'bb.aiAuthoring.prompts.v1';

export function loadLlmBrowserPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        provider: LLM_PROVIDERS.openai,
        model: OPENAI_ASK_MODEL,
      };
    }
    const parsed = JSON.parse(raw);
    const provider = normalizeLlmProviderId(parsed?.provider, LLM_PROVIDERS.openai);
    const model = typeof parsed?.model === 'string' && parsed.model.trim()
      ? parsed.model.trim()
      : (provider === LLM_PROVIDERS.openai ? OPENAI_ASK_MODEL : '');
    return { provider, model };
  } catch {
    return { provider: LLM_PROVIDERS.openai, model: OPENAI_ASK_MODEL };
  }
}

export function saveLlmBrowserPrefs(partial = {}) {
  const current = loadLlmBrowserPrefs();
  const next = {
    provider: normalizeLlmProviderId(partial.provider ?? current.provider, current.provider),
    model: typeof partial.model === 'string'
      ? partial.model.trim()
      : current.model,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

export function loadDomainPrompt(domainId) {
  const id = String(domainId || '').trim();
  if (!id) return '';
  try {
    const raw = localStorage.getItem(PROMPT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return typeof map?.[id] === 'string' ? map[id] : '';
  } catch {
    return '';
  }
}

export function saveDomainPrompt(domainId, prompt) {
  const id = String(domainId || '').trim();
  if (!id) return;
  try {
    const raw = localStorage.getItem(PROMPT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[id] = String(prompt || '');
    localStorage.setItem(PROMPT_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}
