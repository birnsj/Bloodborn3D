/**
 * Browser client for localhost Animation library API.
 */

async function animationsFetch(action, {
  method = 'GET',
  body = null,
  query = {},
} = {}) {
  const qs = new URLSearchParams({ action, ...query });
  const res = await fetch(`/api/animations?${qs}`, {
    method,
    headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || `Animations API failed (${res.status})`);
    err.code = json.code || 'ANIMATIONS_ERROR';
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

export function listAnimations() {
  return animationsFetch('list');
}

export function getAnimation(id) {
  return animationsFetch('get', { query: { id } });
}

export function createAnimation(payload) {
  return animationsFetch('create', { method: 'POST', body: payload });
}

export function updateAnimation(payload) {
  return animationsFetch('update', { method: 'POST', body: payload });
}

export function deleteAnimation(id) {
  return animationsFetch('delete', { method: 'POST', body: { id } });
}

export function setAnimationLibrary(library) {
  return animationsFetch('set-library', { method: 'POST', body: { library } });
}
