/**
 * Multi-provider LLM ids and defaults (browser + Node).
 * Local chat uses OpenAI-compatible /v1 endpoints.
 */

export const LLM_PROVIDERS = Object.freeze({
  openai: 'openai',
  ollama: 'ollama',
  lmstudio: 'lmstudio',
});

export const LLM_PROVIDER_LIST = Object.freeze([
  LLM_PROVIDERS.openai,
  LLM_PROVIDERS.ollama,
  LLM_PROVIDERS.lmstudio,
]);

/** @type {Readonly<Record<string, {
 *   id: string,
 *   label: string,
 *   kind: 'cloud'|'local',
 *   defaultBaseUrl: string|null,
 *   downloadUrl: string|null,
 *   chat: boolean,
 *   vision: boolean,
 *   listModels: boolean,
 *   pullModel: boolean,
 *   requiresApiKey: boolean,
 * }>>} */
export const LLM_PROVIDER_META = Object.freeze({
  [LLM_PROVIDERS.openai]: {
    id: LLM_PROVIDERS.openai,
    label: 'OpenAI (cloud)',
    kind: 'cloud',
    defaultBaseUrl: 'https://api.openai.com/v1',
    downloadUrl: null,
    chat: true,
    vision: true,
    listModels: false,
    pullModel: false,
    requiresApiKey: true,
  },
  [LLM_PROVIDERS.ollama]: {
    id: LLM_PROVIDERS.ollama,
    label: 'Ollama (local)',
    kind: 'local',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    downloadUrl: 'https://ollama.com/download/OllamaSetup.exe',
    chat: true,
    vision: false,
    listModels: true,
    pullModel: true,
    requiresApiKey: false,
  },
  [LLM_PROVIDERS.lmstudio]: {
    id: LLM_PROVIDERS.lmstudio,
    label: 'LM Studio (local)',
    kind: 'local',
    defaultBaseUrl: 'http://127.0.0.1:1234/v1',
    downloadUrl: 'https://lmstudio.ai',
    chat: true,
    vision: false,
    listModels: true,
    pullModel: false,
    requiresApiKey: false,
  },
});

export function normalizeLlmProviderId(raw, fallback = LLM_PROVIDERS.openai) {
  const id = String(raw || '').trim().toLowerCase();
  if (LLM_PROVIDER_LIST.includes(id)) return id;
  return fallback;
}

export function isLocalLlmProvider(providerId) {
  const meta = LLM_PROVIDER_META[normalizeLlmProviderId(providerId)];
  return meta?.kind === 'local';
}

export function defaultBaseUrlForProvider(providerId) {
  const meta = LLM_PROVIDER_META[normalizeLlmProviderId(providerId)];
  return meta?.defaultBaseUrl || null;
}

/** Strip trailing slashes; ensure local URLs stay loopback-ish for display. */
export function normalizeLlmBaseUrl(raw, providerId) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (trimmed) return trimmed;
  return defaultBaseUrlForProvider(providerId) || '';
}
