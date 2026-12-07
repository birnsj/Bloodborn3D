/**
 * OpenAI Ask session: key file + estimate → confirmSpend chat.
 * Network calls are injected for tests.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  OPENAI_ASK_MODEL,
  OPENAI_ASK_SYSTEM,
  estimateAskCostUsd,
  estimateAskTokens,
  fingerprintAskRequest,
  formatAskCostUsd,
  maskOpenAiKey,
  normalizeAskMessages,
} from '../../providers/openai/openaiModels.js';

async function writeKeyJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const body = `${JSON.stringify(value, null, 2)}\n`;
  await fs.writeFile(tmp, body, 'utf8');
  try {
    await fs.rename(tmp, filePath);
  } catch {
    await fs.rm(filePath, { force: true });
    await fs.rename(tmp, filePath);
  }
}

/** @type {Map<string, object>} */
const estimates = new Map();

const ESTIMATE_TTL_MS = 10 * 60 * 1000;

export function clearOpenAiSessionState() {
  estimates.clear();
}

export function openaiKeyPath(projectRoot) {
  return path.join(projectRoot, '.editor-local', 'openai.json');
}

export async function readOpenAiKeyDoc(projectRoot) {
  try {
    const raw = await fs.readFile(openaiKeyPath(projectRoot), 'utf8');
    const parsed = JSON.parse(raw);
    const apiKey = typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
    return { apiKey: apiKey || '' };
  } catch (err) {
    if (err?.code === 'ENOENT') return { apiKey: '' };
    throw err;
  }
}

export async function writeOpenAiKeyDoc(projectRoot, apiKey) {
  const key = String(apiKey || '').trim();
  const file = openaiKeyPath(projectRoot);
  if (!key) {
    try {
      await fs.unlink(file);
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    return { hasKey: false, maskedKey: null };
  }
  await writeKeyJson(file, { schemaVersion: 1, apiKey: key });
  return { hasKey: true, maskedKey: maskOpenAiKey(key) };
}

export async function getOpenAiStatus(projectRoot) {
  const doc = await readOpenAiKeyDoc(projectRoot);
  const hasKey = Boolean(doc.apiKey);
  return {
    ok: true,
    hasKey,
    maskedKey: hasKey ? maskOpenAiKey(doc.apiKey) : null,
    model: OPENAI_ASK_MODEL,
  };
}

export function createAskEstimate({ messages, imageCount = 0, projectContext = '' } = {}) {
  const normalized = normalizeAskMessages(messages);
  if (normalized.length === 0) {
    const err = new Error('Add a message before estimating');
    err.code = 'EMPTY_MESSAGES';
    throw err;
  }
  const context = String(projectContext || '').slice(0, 12000);
  const tokens = estimateAskTokens(normalized, imageCount, context);
  const estimatedUsd = estimateAskCostUsd(tokens);
  const fingerprint = fingerprintAskRequest({
    messages: normalized,
    imageCount: tokens.imageCount,
    model: OPENAI_ASK_MODEL,
    projectContext: context,
  });
  const estimateId = randomUUID();
  const record = {
    estimateId,
    fingerprint,
    model: OPENAI_ASK_MODEL,
    messages: normalized,
    projectContext: context,
    imageCount: tokens.imageCount,
    tokens,
    estimatedUsd,
    createdAt: Date.now(),
    spent: false,
  };
  estimates.set(estimateId, record);
  return {
    ok: true,
    estimateId,
    model: OPENAI_ASK_MODEL,
    inputTokens: tokens.inputTokens,
    outputTokens: tokens.outputTokens,
    totalTokens: tokens.totalTokens,
    imageCount: tokens.imageCount,
    estimatedUsd,
    estimatedUsdLabel: formatAskCostUsd(estimatedUsd),
  };
}

function getLiveEstimate(estimateId) {
  const record = estimates.get(estimateId);
  if (!record) {
    const err = new Error('Estimate not found or expired — estimate again');
    err.code = 'ESTIMATE_NOT_FOUND';
    throw err;
  }
  if (Date.now() - record.createdAt > ESTIMATE_TTL_MS) {
    estimates.delete(estimateId);
    const err = new Error('Estimate expired — estimate again');
    err.code = 'ESTIMATE_EXPIRED';
    throw err;
  }
  if (record.spent) {
    const err = new Error('This estimate was already spent');
    err.code = 'ALREADY_SPENT';
    throw err;
  }
  return record;
}

/**
 * @param {object} args
 * @param {string} args.projectRoot
 * @param {string} args.estimateId
 * @param {boolean} args.confirmSpend
 * @param {{ mime: string, dataUrl: string }[]} [args.images]
 * @param {(url: string, init: RequestInit) => Promise<Response>} [args.fetchImpl]
 */
export async function approveAndChatOpenAi({
  projectRoot,
  estimateId,
  confirmSpend = false,
  images = [],
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!confirmSpend) {
    const err = new Error('confirmSpend required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const record = getLiveEstimate(estimateId);
  const doc = await readOpenAiKeyDoc(projectRoot);
  if (!doc.apiKey) {
    const err = new Error('OpenAI API key not set — Edit → Settings');
    err.code = 'NO_API_KEY';
    throw err;
  }

  let lastUserIndex = -1;
  for (let i = 0; i < record.messages.length; i += 1) {
    if (record.messages[i].role === 'user') lastUserIndex = i;
  }

  const systemContent = record.projectContext
    ? `${OPENAI_ASK_SYSTEM}\n\neditorContext=${record.projectContext}`
    : OPENAI_ASK_SYSTEM;

  const apiMessages = [
    { role: 'system', content: systemContent },
    ...record.messages.map((msg, index) => {
      if (index === lastUserIndex && Array.isArray(images) && images.length > 0) {
        const parts = [{ type: 'text', text: msg.content || '(see attached image)' }];
        for (const img of images.slice(0, 4)) {
          if (!img?.dataUrl || typeof img.dataUrl !== 'string') continue;
          if (!img.dataUrl.startsWith('data:image/')) continue;
          parts.push({
            type: 'image_url',
            image_url: { url: img.dataUrl },
          });
        }
        return { role: 'user', content: parts };
      }
      return { role: msg.role, content: msg.content };
    }),
  ];

  record.spent = true;

  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${doc.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OPENAI_ASK_MODEL,
        messages: apiMessages,
        temperature: 0.4,
      }),
    });
  } catch (err) {
    record.spent = false;
    const wrapped = new Error(String(err?.message || err || 'Network error'));
    wrapped.code = 'NETWORK';
    throw wrapped;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    record.spent = false;
    const err = new Error('Invalid JSON from OpenAI');
    err.code = 'BAD_RESPONSE';
    throw err;
  }

  if (!response.ok) {
    // Ambiguous: request may have been billed — do not un-spend.
    const msg = payload?.error?.message || `OpenAI HTTP ${response.status}`;
    const err = new Error(msg);
    err.code = response.status === 401 ? 'AUTH' : 'PROVIDER';
    err.status = response.status;
    throw err;
  }

  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    const err = new Error('Empty reply from OpenAI');
    err.code = 'EMPTY_REPLY';
    throw err;
  }

  estimates.delete(estimateId);
  return {
    ok: true,
    model: OPENAI_ASK_MODEL,
    reply: text.trim(),
    usage: payload.usage || null,
    estimateId,
  };
}
