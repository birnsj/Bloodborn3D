/**
 * Browser client for the local-dev projects API (`/api/projects`).
 * Create Project / Open Project switch the active assets + project-art roots.
 */
import { setTabProject } from './tabProject.js';

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || res.statusText || 'Projects request failed');
    err.code = data?.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchActiveProject() {
  return parseJson(await fetch('/api/projects?action=active'));
}

export async function listEditorProjects() {
  return parseJson(await fetch('/api/projects?action=list'));
}

export async function fetchDefaultProjectParentDir() {
  const data = await parseJson(await fetch('/api/projects?action=default-parent'));
  return data.path || '';
}

/** Shared so a StrictMode remount or a second Browse click waits on the open picker. */
let pickFolderInFlight = null;

export async function pickProjectParentFolder(initialDir = '', title = 'Choose where to create the project') {
  if (pickFolderInFlight) return pickFolderInFlight;
  pickFolderInFlight = (async () => {
    const { pickFsPath } = await import('./fsBrowserPick.js');
    let start = String(initialDir || '').trim();
    if (!start) {
      try {
        start = await fetchDefaultProjectParentDir();
      } catch {
        start = '';
      }
    }
    const picked = await pickFsPath({
      mode: 'folder',
      title,
      initialDir: start,
      confirmLabel: 'Select Folder',
    });
    if (picked?.cancelled || !picked?.path) {
      return { ok: true, cancelled: true, path: null };
    }
    return { ok: true, cancelled: false, path: picked.path };
  })().finally(() => {
    pickFolderInFlight = null;
  });
  return pickFolderInFlight;
}

/** React folder picker to open an existing project directory. */
export async function pickOpenProjectFolder(initialDir = '') {
  return pickProjectParentFolder(initialDir, 'Open project folder');
}

/** Why the dev server cannot switch projects right now (empty when it can). */
export async function fetchProjectBusy() {
  const data = await parseJson(await fetch('/api/projects?action=busy'));
  return data.busy || [];
}

function adoptProject(data) {
  setTabProject(data?.project);
  return data;
}

export async function createEditorProject(name, parentDir) {
  return adoptProject(await parseJson(await fetch('/api/projects?action=create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parentDir }),
  })));
}

export async function openEditorProject({
  slug,
  isDefault = false,
  projectDir = null,
} = {}) {
  return adoptProject(await parseJson(await fetch('/api/projects?action=open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, isDefault, projectDir }),
  })));
}
