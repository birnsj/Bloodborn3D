/**
 * Usage rows for Help → AI Usage. Numbers come from provider status the editor
 * already fetched. Where the provider has no in-editor ledger, the row keeps
 * the official usage or billing page.
 */
import {
  getLastLlmStatus,
  getLastOpenAiStatus,
} from './connectAiProviders.js';
import { getElevenLabsUiState } from '../elevenlabs/elevenLabsUiStore.js';
import { getMeshyUiState } from '../meshy/meshyUiStore.js';
import { getOpenArtUiState } from '../openart/openArtUiStore.js';
import { getTripoUiState } from '../tripo/tripoUiStore.js';
import { getTripoMcpUiState } from '../tripoMcp/tripoMcpUiStore.js';

export const AI_USAGE_LINKS = {
  openart: {
    href: 'https://openart.ai/suite/manage-workspace?tab=setting',
    label: 'OpenArt workspace',
  },
  meshy: {
    href: 'https://www.meshy.ai/api-console/dashboard',
    label: 'Meshy API dashboard',
  },
  tripo: {
    href: 'https://platform.tripo3d.ai/billing',
    label: 'Tripo API billing',
  },
  'tripo-mcp': {
    href: 'https://studio.tripo3d.ai',
    label: 'Tripo Studio membership',
  },
  elevenlabs: {
    href: 'https://elevenlabs.io/app/usage',
    label: 'ElevenLabs usage',
  },
  openai: {
    href: 'https://platform.openai.com/usage',
    label: 'OpenAI usage',
  },
  ollama: {
    href: 'https://ollama.com',
    label: 'Ollama',
  },
};

function creditLabel(value, unit = 'credits') {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${n.toLocaleString()} ${unit}`;
}

function elevenLabsCharacterUsage(account) {
  const sub = account?.subscription && typeof account.subscription === 'object'
    ? account.subscription
    : account;
  const used = Number(sub?.character_count);
  const limit = Number(sub?.character_limit);
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return null;
  const left = Math.max(0, limit - used);
  return `${left.toLocaleString()} characters left (${used.toLocaleString()} / ${limit.toLocaleString()})`;
}

function statusText(connected, connectedLabel, idleLabel) {
  return connected ? connectedLabel : idleLabel;
}

export function readAiUsageSources() {
  return {
    openArt: getOpenArtUiState(),
    meshy: getMeshyUiState(),
    tripo: getTripoUiState(),
    tripoMcp: getTripoMcpUiState(),
    elevenLabs: getElevenLabsUiState(),
    openai: getLastOpenAiStatus(),
    llm: getLastLlmStatus(),
  };
}

/**
 * @param {ReturnType<typeof readAiUsageSources>} sources
 */
export function buildAiUsageRows(sources = readAiUsageSources()) {
  const openArtStatus = sources.openArt?.status;
  const openArtOk = Boolean(openArtStatus?.ok);
  const meshyStatus = sources.meshy?.status;
  const meshyOk = Boolean(meshyStatus?.ok);
  const tripoStatus = sources.tripo?.status;
  const tripoOk = Boolean(tripoStatus?.ok);
  const tripoMcpOk = Boolean(sources.tripoMcp?.connected);
  const elevenStatus = sources.elevenLabs?.status;
  const elevenOk = Boolean(elevenStatus?.ok);
  const openaiHasKey = Boolean(sources.openai?.hasKey);
  const ollama = sources.llm?.providers?.ollama;

  return [
    {
      id: 'openart',
      name: 'OpenArt',
      connected: openArtOk,
      status: statusText(openArtOk, 'Connected', openArtStatus ? 'Not signed in' : 'Not checked'),
      usage: creditLabel(openArtStatus?.account?.credits)
        || (openArtOk ? 'Credits not reported here — see OpenArt workspace' : '—'),
      ...AI_USAGE_LINKS.openart,
    },
    {
      id: 'meshy',
      name: 'Meshy',
      connected: meshyOk,
      status: statusText(meshyOk, 'Connected', meshyStatus ? 'Not signed in' : 'Not checked'),
      usage: creditLabel(meshyStatus?.balance?.balance)
        || (meshyOk ? 'Credits not reported here — see Meshy dashboard' : '—'),
      ...AI_USAGE_LINKS.meshy,
    },
    {
      id: 'tripo',
      name: 'Tripo',
      connected: tripoOk,
      status: statusText(tripoOk, 'Connected', tripoStatus ? 'Not signed in' : 'Not checked'),
      usage: creditLabel(tripoStatus?.account?.balance, 'API credits')
        || (tripoOk ? 'API credits not reported here — see Tripo billing' : '—'),
      ...AI_USAGE_LINKS.tripo,
    },
    {
      id: 'tripo-mcp',
      name: 'Tripo Studio',
      connected: tripoMcpOk,
      status: statusText(tripoMcpOk, 'Connected', sources.tripoMcp ? 'Not signed in' : 'Not checked'),
      usage: 'Studio subscription credits are on the Membership page (this tool has no live Studio balance)',
      ...AI_USAGE_LINKS['tripo-mcp'],
    },
    {
      id: 'elevenlabs',
      name: 'ElevenLabs',
      connected: elevenOk,
      status: statusText(elevenOk, 'Connected', elevenStatus ? 'Not signed in' : 'Not checked'),
      usage: elevenLabsCharacterUsage(elevenStatus?.account)
        || (elevenOk ? 'Character usage is on the ElevenLabs usage page' : '—'),
      ...AI_USAGE_LINKS.elevenlabs,
    },
    {
      id: 'openai',
      name: 'OpenAI',
      connected: openaiHasKey,
      status: sources.openai
        ? (openaiHasKey ? 'API key saved' : 'No API key')
        : 'Not checked',
      usage: 'Token usage is on the OpenAI usage page (this tool does not keep a token ledger)',
      ...AI_USAGE_LINKS.openai,
    },
    {
      id: 'ollama',
      name: 'Local AI',
      connected: ollama?.online === true,
      status: sources.llm
        ? (ollama?.online === true ? 'Online' : 'Offline')
        : 'Not checked',
      usage: '$0 — local models, no cloud token bill',
      ...AI_USAGE_LINKS.ollama,
    },
  ];
}
