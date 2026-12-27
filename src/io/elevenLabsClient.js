/**
 * Browser client for the localhost ElevenLabs Vite middleware.
 */

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `ElevenLabs request failed (${res.status})`);
    err.code = data.code || null;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchElevenLabsStatus() {
  return parseJson(await fetch('/api/elevenlabs?action=status'));
}

export async function loginElevenLabs() {
  return parseJson(await fetch('/api/elevenlabs?action=login', { method: 'POST' }));
}

export async function fetchElevenLabsVoices() {
  return parseJson(await fetch('/api/elevenlabs?action=voices'));
}

export async function estimateElevenLabsGeneration(body) {
  return parseJson(await fetch('/api/elevenlabs?action=estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }));
}

export async function generateElevenLabs({ estimateId, confirmSpend = false }) {
  return parseJson(await fetch('/api/elevenlabs?action=generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estimateId, confirmSpend }),
  }));
}

export async function importElevenLabsAudio({
  stagingName,
  assetName = null,
  folder = 'Project Content/Sounds',
  tags = ['elevenlabs'],
  meta = {},
} = {}) {
  return parseJson(await fetch('/api/elevenlabs?action=import-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stagingName, assetName, folder, tags, meta }),
  }));
}

/** Upload a local audio file into `.elevenlabs-staging/` for STS / isolation. */
export async function uploadElevenLabsSource(file) {
  const name = file?.name || 'source.mp3';
  const buf = await file.arrayBuffer();
  return parseJson(await fetch(
    `/api/elevenlabs?action=upload-source&name=${encodeURIComponent(name)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buf,
    },
  ));
}

/** Copy a Content Browser `audio` asset into staging for STS / isolation. */
export async function stageElevenLabsSourceFromAsset(assetId) {
  return parseJson(await fetch('/api/elevenlabs?action=stage-from-asset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assetId }),
  }));
}

/** Replace staging with a client-trimmed WAV (or other audio buffer). */
export async function replaceElevenLabsStaging(file, { replaceOf = null } = {}) {
  const name = file?.name || 'trim.wav';
  const buf = await file.arrayBuffer();
  const q = new URLSearchParams({ name });
  if (replaceOf) q.set('replaceOf', replaceOf);
  return parseJson(await fetch(`/api/elevenlabs?action=replace-staging&${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buf,
  }));
}

export async function estimateElevenLabsTool(body) {
  return parseJson(await fetch('/api/elevenlabs?action=tool-estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }));
}

export async function runElevenLabsTool({ estimateId, confirmSpend = false } = {}) {
  return parseJson(await fetch('/api/elevenlabs?action=tool-run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estimateId, confirmSpend }),
  }));
}

export function elevenLabsStagingUrl(stagingRel) {
  if (!stagingRel) return null;
  return `/api/elevenlabs?action=staging-file&name=${encodeURIComponent(stagingRel)}`;
}
