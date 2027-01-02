/**
 * Keeps a write from landing in a project other than the one it was made for (dev only).
 *
 * The active project is one setting for the whole server. A tab names the project it has open on
 * every write, and a write for another project is refused. While writes or a render are running,
 * the project cannot be switched.
 */
import { isTimelineRenderRunning } from './timelineRender.js';
import { getActiveProject } from './projectWorkspace.js';

export const PROJECT_HEADER = 'x-bb-project';

/** Write APIs that never touch project files; a long model download must not block switching. */
const NOT_PROJECT_WRITES = ['/projects', '/llm'];
const IDLE_WAIT_MS = 2000;

let writesInFlight = 0;
let switching = false;

function sendConflict(res, code, error) {
  res.statusCode = 409;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: false, code, error }));
}

const isWrite = (req) => req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';

/** Connect-style middleware mounted at `/api`, ahead of the APIs it protects. */
export function projectSessionMiddleware(req, res, next) {
  const route = String(req.url || '').split('?')[0];
  if (!isWrite(req) || NOT_PROJECT_WRITES.some((prefix) => route === prefix || route.startsWith(`${prefix}/`))) {
    next();
    return;
  }
  if (switching) {
    sendConflict(res, 'PROJECT_SWITCHING', 'Not saved: the project is being switched. Try again.');
    return;
  }
  const tabProject = req.headers?.[PROJECT_HEADER];
  const active = getActiveProject();
  if (tabProject && tabProject !== encodeURIComponent(active.assetsDir || '')) {
    sendConflict(
      res,
      'PROJECT_CHANGED',
      `Not saved: the dev server now has the project “${active.name}” open. `
      + 'Open this tab’s project again (File → Open Project, in any tab), then save again.',
    );
    return;
  }
  writesInFlight += 1;
  let counted = true;
  const done = () => {
    if (!counted) return;
    counted = false;
    writesInFlight -= 1;
  };
  res.once('finish', done);
  res.once('close', done);
  next();
}

/** Why the project cannot be switched right now. Short writes are given a moment to finish. */
export async function listProjectBusyReasons({ waitMs = IDLE_WAIT_MS } = {}) {
  const until = Date.now() + waitMs;
  while (writesInFlight > 0 && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const reasons = [];
  if (isTimelineRenderRunning()) reasons.push('A video render');
  if (writesInFlight > 0) reasons.push('An import, generation or save on the dev server');
  return reasons;
}

/** Run a project switch, refusing writes until it is done. Throws PROJECT_BUSY if work is running. */
export async function switchWhenIdle(apply) {
  const reasons = await listProjectBusyReasons();
  if (reasons.length) {
    throw Object.assign(
      new Error(`Cannot switch projects while this is running: ${reasons.join(', ')}.`),
      { code: 'PROJECT_BUSY' },
    );
  }
  switching = true;
  try {
    return await apply();
  } finally {
    switching = false;
  }
}

export function projectSessionGuardPlugin() {
  return {
    name: 'bloodbound-project-session-guard',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', projectSessionMiddleware);
    },
  };
}
