/**
 * Dev-only Line Producer rules API.
 * Stores one JSON file per project. Does not touch the asset registry.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  defaultLineProducerRules,
  normalizeLineProducerRules,
} from '../src/assets/lineProducerRules.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  atomicWriteJson,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import { TOOL_ROOT, getActiveProject } from './projectWorkspace.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function lineProducerRulesPath(project = getActiveProject()) {
  if (project?.projectDir) {
    return path.join(project.projectDir, '.editor-local', 'line-producer-rules.json');
  }
  const id = String(project?.id || 'bloodbound').replace(/[^a-z0-9_-]/gi, '') || 'bloodbound';
  return path.join(TOOL_ROOT, '.editor-local', `line-producer-rules.${id}.json`);
}

export async function readLineProducerRules(project = getActiveProject()) {
  const file = lineProducerRulesPath(project);
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8'));
    return normalizeLineProducerRules(raw);
  } catch (err) {
    if (err?.code === 'ENOENT') return defaultLineProducerRules();
    throw err;
  }
}

export async function writeLineProducerRules(rules, project = getActiveProject()) {
  const file = lineProducerRulesPath(project);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const normalized = normalizeLineProducerRules(rules);
  await atomicWriteJson(file, normalized);
  return normalized;
}

export function lineProducerRulesApiPlugin() {
  return {
    name: 'bloodbound-line-producer-rules-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/line-producer-rules', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Line Producer rules API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method === 'GET') {
            const project = getActiveProject();
            sendJson(res, 200, {
              ok: true,
              projectId: project.id,
              rules: await readLineProducerRules(project),
            });
            return;
          }
          if (req.method === 'PUT' || req.method === 'POST') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const project = getActiveProject();
            if (body?.projectId && String(body.projectId) !== String(project.id)) {
              sendJson(res, 409, {
                ok: false,
                error: 'Rules belong to a different project.',
                code: 'PROJECT_MISMATCH',
              });
              return;
            }
            const rules = await writeLineProducerRules(body?.rules || body, project);
            sendJson(res, 200, { ok: true, projectId: project.id, rules });
            return;
          }
          sendJson(res, 405, { ok: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          sendJson(res, 500, {
            ok: false,
            error: String(err?.message || err),
            code: err?.code || 'LINE_PRODUCER_RULES_ERROR',
          });
        }
      });
    },
  };
}
