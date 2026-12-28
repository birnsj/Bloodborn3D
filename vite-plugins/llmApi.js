/**
 * Dev-only multi-provider LLM API (`apply: 'serve'` only).
 * Localhost-only. Chat requires confirmSpend:true. Pull requires confirmPull:true.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import { approveAndChat, clearLlmChatSessionState, createChatEstimate } from '../src/dev/llm/chatSession.js';
import { getLlmStatus } from '../src/dev/llm/llmStatus.js';
import { ollamaModelSeesImages, probeProvider, pullOllamaModel } from '../src/dev/llm/llmProbe.js';
import { connectOllamaServer } from '../src/dev/llm/ollamaConnect.js';
import { readLlmPrefs, writeLlmPrefs } from '../src/dev/llm/llmPrefs.js';
import { recommendModelTier, recommendedModelsFor } from '../src/providers/llm/recommendedModels.js';
import { probeHardware } from '../src/dev/llm/hardwareProbe.js';
import {
  isLocalLlmProvider,
  normalizeLlmBaseUrl,
  normalizeLlmProviderId,
  openaiModelSupportsVision,
} from '../src/providers/llm/llmProviders.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

/**
 * `fetchImpl` and `projectRoot` are replaced by tests only.
 */
export function llmApiPlugin({ fetchImpl = globalThis.fetch, projectRoot = PROJECT_ROOT } = {}) {
  return {
    name: 'bloodbound-llm-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/llm', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'LLM API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getLlmStatus(projectRoot));
            return;
          }

          if (req.method === 'GET' && action === 'prefs') {
            sendJson(res, 200, { ok: true, prefs: await readLlmPrefs(projectRoot) });
            return;
          }

          if (req.method === 'POST' && action === 'prefs') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const prefs = await writeLlmPrefs(projectRoot, body || {});
            sendJson(res, 200, { ok: true, prefs });
            return;
          }

          if (req.method === 'POST' && action === 'list-models') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const provider = normalizeLlmProviderId(body?.provider, 'ollama');
            const prefs = await readLlmPrefs(projectRoot);
            const baseUrl = normalizeLlmBaseUrl(
              body?.baseUrl || prefs.baseUrls?.[provider],
              provider,
            );
            const probe = await probeProvider({ provider, baseUrl });
            sendJson(res, 200, { ok: true, ...probe });
            return;
          }

          if (req.method === 'POST' && action === 'connect-ollama') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const prefs = await readLlmPrefs(projectRoot);
            const baseUrl = normalizeLlmBaseUrl(
              body?.baseUrl || prefs.baseUrls?.ollama,
              'ollama',
            );
            const result = await connectOllamaServer({ baseUrl });
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          if (req.method === 'POST' && action === 'test-connection') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const provider = normalizeLlmProviderId(body?.provider, 'ollama');
            const prefs = await readLlmPrefs(projectRoot);
            const baseUrl = normalizeLlmBaseUrl(
              body?.baseUrl || prefs.baseUrls?.[provider],
              provider,
            );
            const probe = await probeProvider({ provider, baseUrl, timeoutMs: 4000 });
            sendJson(res, 200, { ok: true, ...probe });
            return;
          }

          if (req.method === 'GET' && action === 'recommend-models') {
            const hardware = probeHardware();
            const tier = recommendModelTier(hardware);
            sendJson(res, 200, {
              ok: true,
              hardware,
              tier,
              ollama: recommendedModelsFor('ollama', tier),
            });
            return;
          }

          if (req.method === 'POST' && action === 'pull-model') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            if (body?.confirmPull !== true) {
              sendJson(res, 400, {
                ok: false,
                error: 'confirmPull required',
                code: 'APPROVAL_REQUIRED',
              });
              return;
            }
            const prefs = await readLlmPrefs(projectRoot);
            const baseUrl = normalizeLlmBaseUrl(
              body?.baseUrl || prefs.baseUrls?.ollama,
              'ollama',
            );
            const result = await pullOllamaModel({
              baseUrl,
              model: body?.model,
              confirmPull: true,
            });
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'vision-capability') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const prefs = await readLlmPrefs(projectRoot);
            const provider = normalizeLlmProviderId(body?.provider || prefs.provider, 'openai');
            const model = String(body?.model || prefs.model || '').trim();
            const baseUrl = normalizeLlmBaseUrl(
              body?.baseUrl || prefs.baseUrls?.[provider],
              provider,
            );
            if (!model) {
              sendJson(res, 200, {
                ok: true,
                provider,
                model: '',
                local: isLocalLlmProvider(provider),
                supportsVision: false,
                reason: isLocalLlmProvider(provider)
                  ? 'Select a local vision model under Edit → Settings → Local AI.'
                  : 'Select a chat model under Edit → Settings.',
              });
              return;
            }
            if (isLocalLlmProvider(provider)) {
              const sees = await ollamaModelSeesImages({ baseUrl, model, fetchImpl });
              sendJson(res, 200, {
                ok: true,
                provider,
                model,
                local: true,
                supportsVision: sees === true,
                reason: sees === true
                  ? ''
                  : (sees === false
                    ? `${model} cannot see images. Pick a vision model under Edit → Settings → Local AI.`
                    : `Could not confirm that ${model} can see images.`),
              });
              return;
            }
            const sees = openaiModelSupportsVision(model);
            sendJson(res, 200, {
              ok: true,
              provider,
              model,
              local: false,
              supportsVision: sees,
              reason: sees
                ? ''
                : `${model} is not known to see images. Pick a vision model under Edit → Settings.`,
            });
            return;
          }

          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, createChatEstimate({
              provider: body?.provider,
              model: body?.model,
              messages: body?.messages,
              imageCount: body?.imageCount,
              projectContext: body?.projectContext,
              systemPrompt: body?.systemPrompt,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'chat') {
            const body = JSON.parse(await readBodyLimited(req, 12 * 1024 * 1024));
            // A client that cancels or times out closes the response; the request's
            // own 'close' has already fired once the body was read.
            const controller = new AbortController();
            const onClose = () => {
              if (!res.writableEnded) controller.abort();
            };
            res.on('close', onClose);
            try {
              sendJson(res, 200, await approveAndChat({
                projectRoot,
                estimateId: body?.estimateId,
                confirmSpend: body?.confirmSpend === true,
                images: Array.isArray(body?.images) ? body.images : [],
                baseUrl: body?.baseUrl,
                fetchImpl,
                signal: controller.signal,
              }));
            } finally {
              res.off('close', onClose);
            }
            return;
          }

          sendJson(res, 404, { ok: false, error: `Unknown action: ${action}`, code: 'NOT_FOUND' });
        } catch (err) {
          const status = err?.code === 'APPROVAL_REQUIRED' ? 400
            : ['NO_API_KEY', 'NO_MODEL', 'VISION_NEEDS_MODEL'].includes(err?.code) ? 400
              : err?.code === 'ESTIMATE_NOT_FOUND' || err?.code === 'ESTIMATE_EXPIRED' ? 400
                : err?.status && err.status >= 400 && err.status < 600 ? err.status
                  : 500;
          sendJson(res, status, {
            ok: false,
            error: String(err?.message || err || 'LLM error'),
            code: err?.code || 'ERROR',
          });
        }
      });
    },
    configurePreview() {
      clearLlmChatSessionState();
    },
  };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
}
