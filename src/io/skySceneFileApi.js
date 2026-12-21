/**
 * Client for the development-only sky scene file API (`/api/sky-scenes`).
 * Sky scene level files live in Engine Content/Skyboxes/, outside the Levels list.
 */

/** Bare sky scene names on disk (`{ name }` entries), newest list for the Skybox picker. */
export async function listSkyScenes() {
  const res = await fetch('/api/sky-scenes');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to list sky scenes: ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data.scenes) ? data.scenes : [];
}

export async function loadSkySceneFile(name) {
  const res = await fetch(`/api/sky-scenes?name=${encodeURIComponent(name)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load sky scene: ${res.status}`);
  }
  return res.json();
}

export async function saveSkySceneFile(name, levelData) {
  const res = await fetch(`/api/sky-scenes?name=${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(levelData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to save sky scene: ${res.status}`);
  }
  return res.json();
}

/** True when the sky scene file exists. A missing file is a normal state (a new scene), not an error. */
export async function skySceneExists(name) {
  const res = await fetch(`/api/sky-scenes?name=${encodeURIComponent(name)}`);
  return res.ok;
}

export async function copySkySceneFile(fromName, toName) {
  const res = await fetch('/api/sky-scenes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: fromName, to: toName }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to copy sky scene: ${res.status}`);
  }
  return res.json();
}

export async function deleteSkySceneFile(name) {
  const res = await fetch(`/api/sky-scenes?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to delete sky scene: ${res.status}`);
  }
  return res.json();
}
