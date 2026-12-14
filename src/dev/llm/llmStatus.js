/**
 * Aggregate Local AI status for Settings.
 */
import { LLM_PROVIDER_META, LLM_PROVIDERS, normalizeLlmBaseUrl } from '../../providers/llm/llmProviders.js';
import { recommendModelTier, recommendedModelsFor } from '../../providers/llm/recommendedModels.js';
import { getOpenAiStatus } from '../openai/openaiSession.js';
import { probeHardware } from './hardwareProbe.js';
import { probeProvider } from './llmProbe.js';
import { readLlmPrefs } from './llmPrefs.js';

/**
 * @param {string} projectRoot
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 */
export async function getLlmStatus(projectRoot, { fetchImpl = globalThis.fetch } = {}) {
  const prefs = await readLlmPrefs(projectRoot);
  const hardware = probeHardware();
  const tier = recommendModelTier(hardware);
  const openai = await getOpenAiStatus(projectRoot);

  const ollamaBase = normalizeLlmBaseUrl(prefs.baseUrls?.ollama, LLM_PROVIDERS.ollama);
  const lmBase = normalizeLlmBaseUrl(prefs.baseUrls?.lmstudio, LLM_PROVIDERS.lmstudio);

  const [ollama, lmstudio] = await Promise.all([
    probeProvider({ provider: LLM_PROVIDERS.ollama, baseUrl: ollamaBase, fetchImpl }),
    probeProvider({ provider: LLM_PROVIDERS.lmstudio, baseUrl: lmBase, fetchImpl }),
  ]);

  return {
    ok: true,
    prefs,
    hardware,
    tier,
    providers: {
      openai: {
        ...LLM_PROVIDER_META.openai,
        online: openai.hasKey ? true : null,
        hasKey: openai.hasKey,
        maskedKey: openai.maskedKey,
        models: openai.hasKey ? [{ id: openai.model, label: openai.model }] : [],
      },
      ollama: {
        ...LLM_PROVIDER_META.ollama,
        online: ollama.online === true,
        baseUrl: ollamaBase,
        models: ollama.models || [],
        message: ollama.message || null,
        recommended: recommendedModelsFor('ollama', tier),
      },
      lmstudio: {
        ...LLM_PROVIDER_META.lmstudio,
        online: lmstudio.online === true,
        baseUrl: lmBase,
        models: lmstudio.models || [],
        message: lmstudio.message || null,
        recommended: recommendedModelsFor('lmstudio', tier),
      },
    },
  };
}
