/**
 * Dev-only OpenAI Ask API (`apply: 'serve'` only).
 * Key lives in `.editor-local/openai.json`. Paid chat requires confirmSpend:true.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import {
  approveAndChatOpenAi,
  clearOpenAiSessionState,
  createAskEstimate,
  getOpenAiStatus,
  writeOpenAiKeyDoc,
} from '../src/dev/openai/openaiSession.js';
import {
  createSkyImageEstimate,
  generateSkyImageOpenAi,
} from '../src/dev/openai/openaiSkyImage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

export function openaiApiPlugin() {
  return {
    name: 'bloodbound-openai-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/openai', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'OpenAI API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getOpenAiStatus(PROJECT_ROOT));
            return;
          }

          if (req.method === 'POST' && action === 'set-key') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const result = await writeOpenAiKeyDoc(PROJECT_ROOT, body?.apiKey);
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          if (req.method === 'POST' && action === 'clear-key') {
            const result = await writeOpenAiKeyDoc(PROJECT_ROOT, '');
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, createAskEstimate({
              messages: body?.messages,
              imageCount: body?.imageCount,
              projectContext: body?.projectContext,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'sky-estimate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await createSkyImageEstimate({ projectRoot: PROJECT_ROOT, request: body }));
            return;
          }

          if (req.method === 'POST' && action === 'sky-generate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await generateSkyImageOpenAi({
              projectRoot: PROJECT_ROOT,
              estimateId: body?.estimateId,
              confirmSpend: body?.confirmSpend === true,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'chat') {
            const body = JSON.parse(await readBodyLimited(req, 12 * 1024 * 1024));
            sendJson(res, 200, await approveAndChatOpenAi({
              projectRoot: PROJECT_ROOT,
              estimateId: body?.estimateId,
              confirmSpend: body?.confirmSpend === true,
              images: Array.isArray(body?.images) ? body.images : [],
            }));
            return;
          }

          if (req.method === 'POST' && action === 'clear-session' && process.env.NODE_ENV === 'test') {
            clearOpenAiSessionState();
            sendJson(res, 200, { ok: true });
            return;
          }

          sendJson(res, 404, { ok: false, error: 'Unknown action', code: 'NOT_FOUND' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          const code = err?.code || 'ERROR';
          const status = code === 'APPROVAL_REQUIRED' || code === 'EMPTY_MESSAGES' || code === 'NO_API_KEY' || code === 'BAD_REQUEST'
            ? 400
            : code === 'AUTH'
              ? 401
              : code === 'ESTIMATE_NOT_FOUND' || code === 'ESTIMATE_EXPIRED' || code === 'ALREADY_SPENT'
                ? 409
                : code === 'NOT_PANORAMA'
                  ? 422
                  : 500;
          sendJson(res, status, {
            ok: false,
            error: String(err?.message || err),
            code,
          });
        }
      });
    },
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}
