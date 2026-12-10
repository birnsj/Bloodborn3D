/** Browser client for localhost Tripo Studio MCP middleware. No OAuth secrets. */

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `Tripo Studio MCP request failed (${res.status})`);
    err.code = data.code || null;
    err.details = data.details || null;
    throw err;
  }
  return data;
}

export function fetchTripoMcpStatus() {
  return fetch('/api/tripo-mcp?action=status').then(parseJson);
}

export function fetchTripoMcpDefaults() {
  return fetch('/api/tripo-mcp?action=defaults').then(parseJson);
}

export function recoverLatestTripoMcpJob() {
  return fetch('/api/tripo-mcp?action=recover-latest').then(parseJson);
}

export function loginTripoMcp() {
  return fetch('/api/tripo-mcp?action=login', { method: 'POST' }).then(parseJson);
}

export function logoutTripoMcp() {
  return fetch('/api/tripo-mcp?action=logout', { method: 'POST' }).then(parseJson);
}

export function estimateTripoMcp(form) {
  return fetch('/api/tripo-mcp?action=estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ form: form || {} }),
  }).then(parseJson);
}

export function generateTripoMcp({
  estimateId,
  confirmSpend = false,
  referencePath = '',
  viewPaths = null,
  sourceModelId = null,
} = {}) {
  return fetch('/api/tripo-mcp?action=generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      estimateId,
      confirmSpend,
      referencePath,
      viewPaths,
      sourceModelId,
    }),
  }).then(parseJson);
}

export function fetchTripoMcpJob(jobId, { taskId = null, mode = null, form = null } = {}) {
  return fetch('/api/tripo-mcp?action=job', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, taskId, mode, form }),
  }).then(parseJson);
}

export async function uploadTripoMcpReference(file) {
  const buf = await file.arrayBuffer();
  const name = encodeURIComponent(file.name || 'reference.png');
  return fetch(`/api/tripo-mcp?action=upload-reference&name=${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buf,
  }).then(parseJson);
}

export function importTripoMcpMesh({
  relativePath,
  name,
  folder = null,
  character = false,
  heightMeters = null,
  meshyFacingYaw = null,
  meshyFacingYawVersion = null,
} = {}) {
  return fetch('/api/tripo-mcp?action=import-mesh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      relativePath,
      name,
      folder,
      character,
      heightMeters,
      meshyFacingYaw,
      meshyFacingYawVersion,
    }),
  }).then(parseJson);
}

export function tripoMcpStagingFileUrl(relativePath, { cacheBust = null } = {}) {
  const base = `/api/tripo-mcp?action=staging-file&path=${encodeURIComponent(relativePath || '')}`;
  if (cacheBust == null) return base;
  return `${base}&v=${encodeURIComponent(String(cacheBust))}`;
}
