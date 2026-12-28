/**
 * Multi-provider LLM ids and defaults (browser + Node).
 * Local chat uses OpenAI-compatible /v1 endpoints.
 */

export const LLM_PROVIDERS = Object.freeze({
  openai: 'openai',
  ollama: 'ollama',
});

export const LLM_PROVIDER_LIST = Object.freeze([
  LLM_PROVIDERS.openai,
  LLM_PROVIDERS.ollama,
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
    // Ollama's OpenAI-compatible /v1/chat/completions accepts image_url parts
    // when the selected local model can see images. That is per model: the chat session checks the
    // model card and answers VISION_NEEDS_MODEL.
    vision: true,
    listModels: true,
    pullModel: true,
    requiresApiKey: false,
  },
});

export function normalizeLlmProviderId(raw, fallback = LLM_PROVIDERS.openai) {
  const id = String(raw || '').trim().toLowerCase();
  // Map leftover lmstudio ids onto Ollama so saved local sessions stay local.
  if (id === 'lmstudio') return LLM_PROVIDERS.ollama;
  if (LLM_PROVIDER_LIST.includes(id)) return id;
  return fallback;
}

export function isLocalLlmProvider(providerId) {
  const meta = LLM_PROVIDER_META[normalizeLlmProviderId(providerId)];
  return meta?.kind === 'local';
}

export function llmProviderSupportsVision(providerId) {
  const meta = LLM_PROVIDER_META[normalizeLlmProviderId(providerId)];
  return meta?.vision === true;
}

/**
 * OpenAI chat model families documented to accept image input, with their dated
 * snapshots (`<family>-YYYY-MM-DD`). Audio, realtime, transcribe, tts, search,
 * o1-mini, o1-preview, o3-mini and gpt-4-turbo-preview are not listed.
 * Unknown ids are not treated as vision-capable.
 */
export const OPENAI_VISION_MODEL_FAMILIES = Object.freeze([
  'gpt-4o',
  'gpt-4o-mini',
  'chatgpt-4o-latest',
  'gpt-4.1',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
  'gpt-4-turbo',
  'gpt-4-turbo-2024-04-09',
  'gpt-4-vision-preview',
  'o1',
  'o3',
  'o4-mini',
  'gpt-5',
  'gpt-5-mini',
  'gpt-5-nano',
]);

export function openaiModelSupportsVision(model) {
  const id = String(model || '').trim().toLowerCase();
  if (!id) return false;
  return OPENAI_VISION_MODEL_FAMILIES.some((family) => (
    id === family || new RegExp(`^${family.replace(/\./g, '\\.')}-\\d{4}-\\d{2}-\\d{2}$`).test(id)
  ));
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
