/**
 * Browser client for the local-dev projects API (`/api/projects`).
 * Create Project / Open Project switch the active assets + project-art roots.
 */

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

export async function pickProjectParentFolder(initialDir = '', title = 'Choose where to create the project') {
  return parseJson(await fetch('/api/projects?action=pick-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initialDir, title }),
  }));
}

/** Windows Explorer folder picker to open an existing project directory. */
export async function pickOpenProjectFolder(initialDir = '') {
  return pickProjectParentFolder(initialDir, 'Open project folder');
}

export async function createEditorProject(name, parentDir) {
  return parseJson(await fetch('/api/projects?action=create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parentDir }),
  }));
}

export async function openEditorProject({
  slug,
  isDefault = false,
  projectDir = null,
} = {}) {
  return parseJson(await fetch('/api/projects?action=open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, isDefault, projectDir }),
  }));
}
