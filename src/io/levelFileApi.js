/**
 * Client for the development-only level file API.
 * Uses Vite middleware under /api/levels — not localStorage.
 */

export async function listLevels() {
  const res = await fetch('/api/levels');
  if (!res.ok) {
    throw new Error(`Failed to list levels: ${res.status}`);
  }
  const data = await res.json();
  return data.levels || [];
}

export async function loadLevelFile(name) {
  const res = await fetch(`/api/levels?name=${encodeURIComponent(name)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load level: ${res.status}`);
  }
  return res.json();
}

/** Rename a level inside its folder. `newBaseName` is a file name only (no folder). */
export async function renameLevelFile(name, newBaseName) {
  const res = await fetch(`/api/levels?name=${encodeURIComponent(name)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: newBaseName }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to rename level: ${res.status}`);
  }
  return res.json();
}

export async function deleteLevelFile(name) {
  const res = await fetch(`/api/levels?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to delete level: ${res.status}`);
  }
  return res.json();
}

export async function saveLevelFile(name, levelData) {
  const res = await fetch(`/api/levels?name=${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(levelData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to save level: ${res.status}`);
  }
  return res.json();
}

async function parseLevelPick(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || res.statusText || 'Level picker failed');
    err.code = data?.code || `HTTP_${res.status}`;
    throw err;
  }
  return data;
}

async function levelPickStartDir() {
  const res = await fetch('/api/levels?action=pick-start');
  const data = await res.json().catch(() => ({}));
  return data.initialDir || '';
}

/** React file picker for a level under this project’s Levels folders. */
export async function pickOpenLevelFile({ title = 'Open Level', fileName } = {}) {
  const { pickFsPath } = await import('./fsBrowserPick.js');
  const picked = await pickFsPath({
    mode: 'open',
    title,
    fileName,
    initialDir: await levelPickStartDir(),
    extensions: ['.json'],
    confirmLabel: 'Open',
  });
  if (picked?.cancelled || !picked?.path) {
    return { ok: true, cancelled: true, name: null, path: null };
  }
  return parseLevelPick(await fetch('/api/levels?action=pick-open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, fileName, path: picked.path }),
  }));
}

/** React save picker for a level under this project’s Levels folders. */
export async function pickSaveLevelFile({
  title = 'Save Level As',
  fileName = 'untitled.json',
} = {}) {
  const { pickFsPath } = await import('./fsBrowserPick.js');
  const picked = await pickFsPath({
    mode: 'save',
    title,
    fileName,
    initialDir: await levelPickStartDir(),
    extensions: ['.json'],
    confirmLabel: 'Save',
  });
  if (picked?.cancelled || !picked?.path) {
    return { ok: true, cancelled: true, name: null, path: null };
  }
  return parseLevelPick(await fetch('/api/levels?action=pick-save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, fileName, path: picked.path }),
  }));
}
