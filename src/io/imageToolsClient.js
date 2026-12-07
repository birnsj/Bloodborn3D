/**
 * Browser client for the local-dev image edit API (`/api/imagetools`).
 * The picture is edited in the browser; this only stores the finished file as the staged result.
 */

function apiError(data, res) {
  const err = new Error(data.error || `Image tools API ${res.status}`);
  err.code = data.code || `HTTP_${res.status}`;
  err.status = res.status;
  return err;
}

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(data, res);
  return data;
}

/**
 * AI-upscale `file` (the picture the Edit Image window is showing) 2x or 4x on this machine.
 * Free and local; resolves to the bigger picture as a PNG Blob. Nothing is stored on the server.
 */
export async function upscalePictureFile(file, scale) {
  const res = await fetch(`/api/imagetools?action=upscale-picture&scale=${encodeURIComponent(scale)}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) throw apiError(await res.json().catch(() => ({})), res);
  return res.blob();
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

export async function revertImageEdits(stagingId) {
  const res = await fetch('/api/imagetools?action=revert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stagingId }),
  });
  return readJson(res);
}
