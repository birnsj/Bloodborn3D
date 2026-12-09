/**
 * Browser client for localhost multi-site HDRI browse/download.
 */

async function hdriFetch(action, { method = 'GET', body, query } = {}) {
  const qs = new URLSearchParams({ action, ...(query || {}) });
  const res = await fetch(`/api/hdri?${qs}`, {
    method,
    headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!payload || typeof payload !== 'object') {
    const err = new Error(
      res.ok
        ? 'HDRI API unavailable — restart the local editor server (npm run dev).'
        : `HDRI API HTTP ${res.status}`,
    );
    err.code = 'BAD_RESPONSE';
    err.status = res.status;
    throw err;
  }
  if (!res.ok || payload.ok !== true) {
    const err = new Error(payload.error || `HDRI API HTTP ${res.status}`);
    err.code = payload.code || 'HTTP';
    err.status = res.status;
    throw err;
  }
  return payload;
}

export function fetchHdriSites(site = 'polyhaven') {
  return hdriFetch('sites', { query: { site } });
}

export function listHdriCatalog({
  site = 'polyhaven',
  category = 'outdoor',
  search = '',
  limit = 48,
  offset = 0,
} = {}) {
  return hdriFetch('list', {
    query: {
      site,
      category,
      q: search,
      limit: String(limit),
      offset: String(offset),
    },
  });
}

export function fetchHdriFiles({ site = 'polyhaven', id }) {
  return hdriFetch('files', { query: { site, id } });
}

export function downloadHdri({ site = 'polyhaven', id, resolution }) {
  return hdriFetch('download', {
    method: 'POST',
    body: { site, id, resolution },
  });
}
