/**
 * Client for the localhost React file / folder picker API.
 */

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || res.statusText || 'File browser request failed');
    err.code = data?.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchFsBrowserRoots() {
  return parseJson(await fetch('/api/fs-browser?action=roots'));
}

export async function listFsBrowserDir(dirPath = '', query = '') {
  const params = new URLSearchParams({ action: 'list' });
  if (dirPath) params.set('path', dirPath);
  if (query) params.set('query', query);
  return parseJson(await fetch(`/api/fs-browser?${params}`));
}

export async function createFsBrowserFolder(parent, name) {
  return parseJson(await fetch('/api/fs-browser?action=mkdir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parent, name }),
  }));
}
