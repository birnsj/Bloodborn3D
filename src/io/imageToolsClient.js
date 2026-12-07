/**
 * Browser client for the local-dev image edit API (`/api/imagetools`).
 * The picture is edited in the browser; this only stores the finished file as the staged result.
 */

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Image tools API ${res.status}`);
    err.code = data.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Store `file` (the edited picture) as the current image of an OpenArt staging result. */
export async function applyImageEdit({ stagingId, op, params = {}, file }) {
  const qs = new URLSearchParams({
    action: 'apply',
    stagingId,
    op,
    params: JSON.stringify(params),
  });
  const res = await fetch(`/api/imagetools?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
  return readJson(res);
}

/** Is the local AI upscaler installed? Never throws for a missing program: read `ok`. */
export async function fetchUpscaleStatus({ refresh = false } = {}) {
  const res = await fetch(`/api/imagetools?action=upscale-status${refresh ? '&refresh=1' : ''}`);
  return readJson(res);
}

/** AI-upscale the staged picture 2x or 4x on this machine (free; can take a while on big images). */
export async function upscaleStagedImage({ stagingId, scale }) {
  const res = await fetch('/api/imagetools?action=upscale', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stagingId, scale }),
  });
  return readJson(res);
}

export async function revertImageEdits(stagingId) {
  const res = await fetch('/api/imagetools?action=revert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stagingId }),
  });
  return readJson(res);
}
