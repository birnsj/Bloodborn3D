/**
 * Silent editor-start connect for AI providers that already have stored credentials.
 * Checks status (and fills the same UI stores the provider panels use). Does not start
 * browser / device login, does not pull models, and does not spend.
 */
import { fetchLlmStatus } from '../../io/llmClient.js';
import { fetchOpenAiStatus } from '../../io/openaiClient.js';
import { elevenLabsRefreshStatus } from '../elevenlabs/elevenLabsUiStore.js';
import { meshyConnect } from '../meshy/meshyUiStore.js';
import { openArtConnect } from '../openart/openArtUiStore.js';
import { tripoConnect } from '../tripo/tripoUiStore.js';
import { tripoMcpConnect } from '../tripoMcp/tripoMcpUiStore.js';

const DEFAULT_CONNECT = {
  openArtConnect,
  meshyConnect,
  tripoConnect,
  tripoMcpConnect,
  elevenLabsRefreshStatus,
  fetchOpenAiStatus,
  fetchLlmStatus,
};

let inflight = null;
let lastOpenAiStatus = null;
let lastLlmStatus = null;

export function getLastOpenAiStatus() {
  return lastOpenAiStatus;
}

export function getLastLlmStatus() {
  return lastLlmStatus;
}

export function resetAiProviderConnectForTests() {
  inflight = null;
  lastOpenAiStatus = null;
  lastLlmStatus = null;
}

/**
 * @param {Partial<typeof DEFAULT_CONNECT>} [overrides]
 * @returns {Promise<PromiseSettledResult<unknown>[]>}
 */
export function connectAllAiProviders(overrides = {}) {
  if (inflight) return inflight;
  const deps = { ...DEFAULT_CONNECT, ...overrides };
  inflight = (async () => {
    const results = await Promise.allSettled([
      Promise.resolve().then(() => deps.openArtConnect()),
      Promise.resolve().then(() => deps.meshyConnect()),
      Promise.resolve().then(() => deps.tripoConnect()),
      Promise.resolve().then(() => deps.tripoMcpConnect()),
      Promise.resolve().then(() => deps.elevenLabsRefreshStatus()),
      Promise.resolve().then(() => deps.fetchOpenAiStatus()).then((status) => {
        lastOpenAiStatus = status;
        return status;
      }),
      Promise.resolve().then(() => deps.fetchLlmStatus()).then((status) => {
        lastLlmStatus = status;
        return status;
      }),
    ]);
    return results;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
