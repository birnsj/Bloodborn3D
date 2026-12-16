/** Browser client for the localhost Tripo middleware. No credentials. */

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `Tripo request failed (${res.status})`);
    err.code = data.code || null;
    throw err;
  }
  return data;
}

export function fetchTripoStatus() {
  return fetch('/api/tripo?action=status').then(parseJson);
}

export function recoverTripoJob() {
  return fetch('/api/tripo?action=recover-job', { method: 'POST' }).then(parseJson);
}

/** Reinstall the goblin empty-state Results mesh after Discard. */
export function restoreTripoSeed() {
  return fetch('/api/tripo?action=restore-seed', { method: 'POST' }).then(parseJson);
}

export function loginTripo() {
  return fetch('/api/tripo?action=login', { method: 'POST' }).then(parseJson);
}

export function estimateTripo(body) {
  return fetch('/api/tripo?action=estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then(parseJson);
}

export function generateTripo({ estimateId, confirmSpend = false, inputPath = '' }) {
  return fetch('/api/tripo?action=generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estimateId, confirmSpend, inputPath }),
  }).then(parseJson);
}

export function topupTripo() {
  return fetch('/api/tripo?action=topup', { method: 'POST' }).then(parseJson);
}

export function importTripoMesh({
  relativePath,
  name,
  folder = null,
  textureFolder = null,
  character = false,
  heightMeters = null,
  meshyFacingYaw = false,
  meshyFacingYawVersion = 0,
} = {}) {
  return fetch('/api/tripo?action=import-mesh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      relativePath,
      name,
      folder,
      textureFolder,
      character,
      heightMeters,
      meshyFacingYaw,
      meshyFacingYawVersion,
    }),
  }).then(parseJson);
}

export async function uploadTripoReference(file) {
  const buf = await file.arrayBuffer();
  const name = encodeURIComponent(file.name || 'reference.png');
  return fetch(`/api/tripo?action=upload-reference&name=${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buf,
  }).then(parseJson);
}

export function tripoStagingPreviewUrl(relativePath, { cacheBust = null } = {}) {
  if (!relativePath) return null;
  const base = `/api/tripo?action=staging-file&path=${encodeURIComponent(relativePath)}`;
  return cacheBust != null ? `${base}&v=${encodeURIComponent(String(cacheBust))}` : base;
}
