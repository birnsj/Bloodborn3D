/**
 * Browser client for the local-dev canvas API (`/api/canvas`).
 */

async function canvasFetch(action, { method = 'GET', body = null, query = {} } = {}) {
  const qs = new URLSearchParams({ action, ...query });
  const res = await fetch(`/api/canvas?${qs}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Canvas API ${res.status}`);
    err.code = data.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Load a saved canvas asset: { ok, asset, canvas }. */
export function loadCanvasAsset(assetId) {
  return canvasFetch('get', { query: { assetId } });
}

/** Save a canvas as a project asset (new when `assetId` is null): { ok, asset }. */
export function saveCanvasToProject({ assetId = null, canvas }) {
  return canvasFetch('save', { method: 'POST', body: { assetId, canvas } });
}

/** Delete a saved canvas asset: { ok }. */
export function deleteCanvasAsset(assetId) {
  return canvasFetch('delete', { method: 'POST', body: { assetId } });
}
