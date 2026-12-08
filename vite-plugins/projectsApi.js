/**
 * Dev-only Create / Open Project API + active-root wiring + /assets static serve.
 * Localhost only. Never deletes public/assets.
 */
import fs, { createReadStream } from 'node:fs';
import path from 'node:path';
import { setActiveAssetsDir } from './assetFileApi.js';
import { setLevelsAssetsRoot } from './levelFileApi.js';
import { setActiveProjectArtDir } from './projectArtApi.js';
import { setSkySceneAssetsRoot } from './skySceneFileApi.js';
import {
  DEFAULT_PROJECT_ID,
  createProject,
  getActiveProject,
  getAssetsDir,
  getDefaultProjectParentDir,
  listProjects,
  loadActiveProjectFromDisk,
  registerProjectRootsApplicator,
  setActiveDefaultProject,
  setActiveProjectByDir,
  setActiveProjectBySlug,
  slugifyProjectName,
} from './projectWorkspace.js';
import { pickFolderDialog } from './pickFolder.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
};

function applyActiveRoots(descriptor) {
  if (!descriptor?.assetsDir) return;
  setActiveAssetsDir(descriptor.assetsDir, { allowDefault: true });
  setLevelsAssetsRoot(descriptor.assetsDir);
  setSkySceneAssetsRoot(descriptor.assetsDir);
  if (descriptor.projectArtDir) {
    setActiveProjectArtDir(descriptor.projectArtDir);
  }
}

export function wireProjectRootsApplicator() {
  registerProjectRootsApplicator(applyActiveRoots);
}

wireProjectRootsApplicator();

function publicProject(descriptor) {
  return {
    id: descriptor.id,
    name: descriptor.name,
    slug: descriptor.slug,
    isDefault: Boolean(descriptor.isDefault),
    projectDir: descriptor.projectDir || null,
    assetsDir: descriptor.assetsDir || null,
    assetsRel: descriptor.isDefault
      ? 'public/assets'
      : (descriptor.projectDir ? `${String(descriptor.projectDir).replace(/\\/g, '/')}/assets` : null),
    projectArtRel: descriptor.isDefault
      ? 'project-art'
      : (descriptor.projectDir ? `${String(descriptor.projectDir).replace(/\\/g, '/')}/project-art` : null),
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function mimeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

/**
 * Serve `/assets/*` from the active project assets directory.
 * Runs before Vite's public/ static so Create Project roots are visible in the browser.
 */
function activeAssetsStaticMiddleware(req, res, next) {
  try {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/assets/') && rawUrl !== '/assets') {
      next();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const url = new URL(rawUrl, 'http://localhost');
    let rel = decodeURIComponent(url.pathname.replace(/^\/assets\/?/, ''));
    if (!rel || rel.endsWith('/')) {
      next();
      return;
    }
    const assetsDir = getAssetsDir();
    let abs;
    try {
      abs = resolveContainedPath(assetsDir, rel);
    } catch {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      next();
      return;
    }
    const type = mimeFor(abs);
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(abs).pipe(res);
  } catch (err) {
    res.statusCode = 500;
    res.end(String(err?.message || err));
  }
}

export function projectsApiPlugin() {
  return {
    name: 'bloodbound-projects-api',
    apply: 'serve',
    async configureServer(server) {
      // Apply persisted active project before handling requests.
      try {
        await loadActiveProjectFromDisk();
      } catch (err) {
        console.warn('[projects] failed to load active project:', err?.message || err);
        applyActiveRoots(getActiveProject());
      }

      server.middlewares.use(activeAssetsStaticMiddleware);

      server.middlewares.use('/api/projects', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Projects API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && (action === 'active' || action === '')) {
            sendJson(res, 200, {
              ok: true,
              project: publicProject(getActiveProject()),
              projects: await listProjects(),
              defaultParentDir: getDefaultProjectParentDir(),
            });
            return;
          }

          if (req.method === 'GET' && action === 'list') {
            sendJson(res, 200, {
              ok: true,
              projects: await listProjects(),
              active: publicProject(getActiveProject()),
              defaultParentDir: getDefaultProjectParentDir(),
            });
            return;
          }

          if (req.method === 'GET' && action === 'default-parent') {
            sendJson(res, 200, {
              ok: true,
              path: getDefaultProjectParentDir(),
            });
            return;
          }

          if (req.method === 'POST' && action === 'pick-folder') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const chosen = await pickFolderDialog({
              title: body?.title || 'Choose where to create the project',
              initialDir: body?.initialDir || getDefaultProjectParentDir(),
            });
            if (!chosen) {
              sendJson(res, 200, { ok: true, cancelled: true, path: null });
              return;
            }
            sendJson(res, 200, { ok: true, cancelled: false, path: chosen });
            return;
          }

          if (req.method === 'POST' && action === 'create') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const project = await createProject({
              name: body?.name,
              parentDir: body?.parentDir,
            });
            sendJson(res, 200, { ok: true, project: publicProject(project) });
            return;
          }

          if (req.method === 'POST' && action === 'open') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            let project;
            if (body?.isDefault === true) {
              project = await setActiveDefaultProject();
            } else if (body?.projectDir) {
              project = await setActiveProjectByDir(body.projectDir);
            } else {
              const slug = slugifyProjectName(body?.slug || body?.id || '');
              if (!slug || slug === DEFAULT_PROJECT_ID) {
                project = await setActiveDefaultProject();
              } else {
                project = await setActiveProjectBySlug(slug);
              }
            }
            sendJson(res, 200, { ok: true, project: publicProject(project) });
            return;
          }

          sendJson(res, 404, { ok: false, error: 'Unknown action', code: 'UNKNOWN_ACTION' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          const code = err?.code || 'PROJECT_ERROR';
          const status = code === 'NAME_REQUIRED' || code === 'INVALID_NAME' || code === 'NAME_RESERVED'
            || code === 'PROJECT_EXISTS' || code === 'INVALID_PROJECT'
            || code === 'INVALID_PARENT' || code === 'PARENT_NOT_FOUND'
            ? 400
            : code === 'PROJECT_NOT_FOUND' || code === 'ENGINE_KIT_MISSING'
              ? 404
              : 500;
          sendJson(res, status, { ok: false, error: String(err.message || err), code });
        }
      });
    },
  };
}

/** Test helper: expose static middleware without standing up Vite. */
export function __testActiveAssetsMiddleware() {
  return activeAssetsStaticMiddleware;
}

/** Ensure tool roots are applied (for unit tests that import createProject). */
export function __testApplyActiveRoots() {
  applyActiveRoots(getActiveProject());
}
