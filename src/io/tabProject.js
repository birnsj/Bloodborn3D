/**
 * Names the project this editor tab has open on every write to the dev API, so the server can
 * refuse a write meant for a project that is no longer the active one. Editor only.
 */
export const PROJECT_HEADER = 'X-BB-Project';

let projectKey = null;
let installed = false;

/** @param {{ assetsDir?: string|null }|null} project as returned by `/api/projects` */
export function setTabProject(project) {
  projectKey = project?.assetsDir ? encodeURIComponent(project.assetsDir) : null;
}

/** The request init to send, with the project header added to writes to our own `/api/`. */
export function withProjectHeader(input, init, origin = globalThis.location?.origin || '') {
  const url = typeof input === 'string' ? input : String(input?.url || input);
  const method = String(init?.method || input?.method || 'GET').toUpperCase();
  const ours = url.startsWith('/api/') || (origin && url.startsWith(`${origin}/api/`));
  if (!projectKey || !ours || method === 'GET' || method === 'HEAD') return init;
  const headers = new Headers(init?.headers || input?.headers || {});
  headers.set(PROJECT_HEADER, projectKey);
  return { ...init, headers };
}

/** Wrap `fetch` once, and learn which project this tab starts in. */
export function installProjectHeader(target = globalThis) {
  if (installed || typeof target.fetch !== 'function') return;
  installed = true;
  const send = target.fetch.bind(target);
  target.fetch = (input, init) => send(input, withProjectHeader(input, init));
  void send('/api/projects?action=active')
    .then((res) => res.json())
    // A switch made while this was loading already named the newer project.
    .then((data) => { if (!projectKey) setTabProject(data?.project); })
    .catch(() => { /* no dev API: writes go unnamed */ });
}
