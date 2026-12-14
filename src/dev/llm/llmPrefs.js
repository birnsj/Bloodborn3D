/**
 * Server-side LLM prefs (`.editor-local/llm.json`).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  LLM_PROVIDERS,
  normalizeLlmBaseUrl,
  normalizeLlmProviderId,
} from '../../providers/llm/llmProviders.js';
import { OPENAI_ASK_MODEL } from '../../providers/openai/openaiModels.js';

export function llmPrefsPath(projectRoot) {
  return path.join(projectRoot, '.editor-local', 'llm.json');
}

/**
 * @param {unknown} raw
 */
export function normalizeLlmPrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const provider = normalizeLlmProviderId(src.provider, LLM_PROVIDERS.openai);
  const model = typeof src.model === 'string' && src.model.trim()
    ? src.model.trim()
    : (provider === LLM_PROVIDERS.openai ? OPENAI_ASK_MODEL : '');
  const baseUrls = {};
  const srcUrls = src.baseUrls && typeof src.baseUrls === 'object' ? src.baseUrls : {};
  for (const id of ['ollama', 'lmstudio']) {
    if (typeof srcUrls[id] === 'string' && srcUrls[id].trim()) {
      baseUrls[id] = normalizeLlmBaseUrl(srcUrls[id], id);
    }
  }
  return {
    schemaVersion: 1,
    provider,
    model,
    baseUrls,
  };
}

export async function readLlmPrefs(projectRoot) {
  try {
    const raw = await fs.readFile(llmPrefsPath(projectRoot), 'utf8');
    return normalizeLlmPrefs(JSON.parse(raw));
  } catch (err) {
    if (err?.code === 'ENOENT') return normalizeLlmPrefs({});
    throw err;
  }
}

export async function writeLlmPrefs(projectRoot, patch = {}) {
  const current = await readLlmPrefs(projectRoot);
  const next = normalizeLlmPrefs({
    ...current,
    ...patch,
    baseUrls: {
      ...current.baseUrls,
      ...(patch.baseUrls && typeof patch.baseUrls === 'object' ? patch.baseUrls : {}),
    },
  });
  const file = llmPrefsPath(projectRoot);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const body = `${JSON.stringify(next, null, 2)}\n`;
  await fs.writeFile(tmp, body, 'utf8');
  try {
    await fs.rename(tmp, file);
  } catch {
    await fs.rm(file, { force: true });
    await fs.rename(tmp, file);
  }
  return next;
}
