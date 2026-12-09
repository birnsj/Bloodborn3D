/**
 * Poly Haven HDRI helpers for the localhost Skybox download API.
 * Free CC0 assets — no API key, no spend gate. Network only from the Vite plugin.
 */
import {
  HDRI_DOWNLOAD_LIMIT,
  formatBytes as sharedFormatBytes,
  normalizeResolution as sharedNormalizeResolution,
} from '../hdriDownload/shared.js';

export const POLYHAVEN_API = 'https://api.polyhaven.com';
export const POLYHAVEN_SITE = 'https://polyhaven.com';
export const POLYHAVEN_THUMB = 'https://cdn.polyhaven.com/asset_img/thumbs';

/** Resolutions offered for Poly Haven in the Skybox editor. */
export const POLYHAVEN_RESOLUTIONS = ['1k', '2k', '4k'];

/** Soft cap shared with other HDRI sources. */
export const POLYHAVEN_DOWNLOAD_LIMIT = HDRI_DOWNLOAD_LIMIT;

export const POLYHAVEN_CATEGORIES = [
  { id: 'outdoor', label: 'Outdoor' },
  { id: 'indoor', label: 'Indoor' },
  { id: 'skies', label: 'Skies' },
  { id: 'night', label: 'Night' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'sunrise-sunset', label: 'Sunrise / sunset' },
  { id: 'studio', label: 'Studio' },
  { id: 'nature', label: 'Nature' },
  { id: 'urban', label: 'Urban' },
];

const UA = { 'User-Agent': 'BloodBound3D/0.1 (Skybox Poly Haven download; localhost editor)' };
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

export function isPolyHavenId(id) {
  return typeof id === 'string' && ID_RE.test(id.trim());
}

export function normalizeResolution(value) {
  const r = sharedNormalizeResolution(value);
  return POLYHAVEN_RESOLUTIONS.includes(r) ? r : null;
}

export function thumbUrl(id, width = 128) {
  if (!isPolyHavenId(id)) return '';
  return `${POLYHAVEN_THUMB}/${encodeURIComponent(id)}.png?width=${width}&height=${width}`;
}

export function formatBytes(n) {
  return sharedFormatBytes(n);
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) {
    const err = new Error(`Poly Haven ${res.status} for ${url}`);
    err.code = 'POLYHAVEN_HTTP';
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/**
 * List HDRIs from Poly Haven. Category is optional; search filters name/id/tags locally.
 */
/** Page size used by the Skybox browse UI. */
export const POLYHAVEN_PAGE_SIZE = 48;

export async function listPolyHavenHdris({
  category = 'outdoor',
  search = '',
  limit = POLYHAVEN_PAGE_SIZE,
  offset = 0,
} = {}) {
  const cat = String(category || '').trim();
  const qs = new URLSearchParams({ t: 'hdris' });
  if (cat && cat !== 'all') qs.set('c', cat);
  const raw = await fetchJson(`${POLYHAVEN_API}/assets?${qs}`);
  const needle = String(search || '').trim().toLowerCase();
  const items = Object.entries(raw || {}).map(([id, info]) => ({
    id,
    name: info?.name || id,
    categories: Array.isArray(info?.categories) ? info.categories : [],
    tags: Array.isArray(info?.tags) ? info.tags : [],
    downloadCount: Number(info?.download_count) || 0,
    maxResolution: info?.max_resolution || null,
    thumbUrl: thumbUrl(id),
    pageUrl: `${POLYHAVEN_SITE}/a/${id}`,
  }));
  const filtered = needle
    ? items.filter((item) => {
      const hay = `${item.id} ${item.name} ${item.tags.join(' ')} ${item.categories.join(' ')}`.toLowerCase();
      return hay.includes(needle);
    })
    : items;
  filtered.sort((a, b) => b.downloadCount - a.downloadCount || a.name.localeCompare(b.name));
  const pageSize = Math.min(Math.max(Number(limit) || POLYHAVEN_PAGE_SIZE, 1), 100);
  const start = Math.max(0, Number(offset) || 0);
  const page = filtered.slice(start, start + pageSize);
  return {
    ok: true,
    category: cat || 'all',
    search: needle,
    total: filtered.length,
    offset: start,
    limit: pageSize,
    hasMore: start + page.length < filtered.length,
    items: page,
  };
}

/** Available HDR resolutions and sizes for one asset. */
export async function getPolyHavenHdrFiles(id) {
  if (!isPolyHavenId(id)) {
    const err = new Error('Invalid Poly Haven asset id');
    err.code = 'BAD_ID';
    throw err;
  }
  const files = await fetchJson(`${POLYHAVEN_API}/files/${encodeURIComponent(id)}`);
  const hdri = files?.hdri || {};
  const resolutions = POLYHAVEN_RESOLUTIONS.map((res) => {
    const hdr = hdri[res]?.hdr;
    if (!hdr?.url) return null;
    return {
      resolution: res,
      size: Number(hdr.size) || 0,
      sizeLabel: formatBytes(hdr.size),
      url: hdr.url,
      tooLarge: (Number(hdr.size) || 0) > POLYHAVEN_DOWNLOAD_LIMIT,
    };
  }).filter(Boolean);
  return {
    ok: true,
    id,
    resolutions,
  };
}

/**
 * Download one HDR and import it as a Project Content environment texture.
 * @param {{ id: string, resolution: string, importTextureBuffer: Function }} opts
 */
export async function downloadPolyHavenHdr({
  id,
  resolution,
  importTextureBuffer,
}) {
  if (!isPolyHavenId(id)) {
    const err = new Error('Invalid Poly Haven asset id');
    err.code = 'BAD_ID';
    throw err;
  }
  const res = normalizeResolution(resolution);
  if (!res) {
    const err = new Error(`Resolution must be one of ${POLYHAVEN_RESOLUTIONS.join(', ')}`);
    err.code = 'BAD_RESOLUTION';
    throw err;
  }
  if (typeof importTextureBuffer !== 'function') {
    const err = new Error('importTextureBuffer is required');
    err.code = 'MISCONFIGURED';
    throw err;
  }

  const [fileInfo, info] = await Promise.all([
    getPolyHavenHdrFiles(id),
    fetchJson(`${POLYHAVEN_API}/info/${encodeURIComponent(id)}`).catch(() => null),
  ]);
  const pick = fileInfo.resolutions.find((r) => r.resolution === res);
  if (!pick) {
    const err = new Error(`No ${res} HDR for ${id}`);
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (pick.tooLarge || pick.size > POLYHAVEN_DOWNLOAD_LIMIT) {
    const err = new Error(
      `${res} HDR is ${pick.sizeLabel} (limit ${formatBytes(POLYHAVEN_DOWNLOAD_LIMIT)}). Choose a smaller size.`,
    );
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }

  const dl = await fetch(pick.url, { headers: UA });
  if (!dl.ok) {
    const err = new Error(`Download failed (${dl.status})`);
    err.code = 'POLYHAVEN_HTTP';
    err.status = dl.status;
    throw err;
  }
  const buffer = Buffer.from(await dl.arrayBuffer());
  if (buffer.length > POLYHAVEN_DOWNLOAD_LIMIT) {
    const err = new Error(`Downloaded file exceeds ${formatBytes(POLYHAVEN_DOWNLOAD_LIMIT)}`);
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }

  const displayName = info?.name || id;
  const originalName = `${id}_${res}.hdr`;
  const sourceUrl = `${POLYHAVEN_SITE}/a/${id}`;
  const imported = await importTextureBuffer(buffer, originalName, {
    name: `${displayName} (Poly Haven ${res})`,
    tags: ['environment', 'hdri', 'polyhaven', 'cc0', 'downloaded'],
    maxBytes: POLYHAVEN_DOWNLOAD_LIMIT,
    extraMeta: {
      skyImage: true,
      source: sourceUrl,
      license: 'CC0',
      attribution: `Poly Haven — ${id} (${res} HDR)`,
      polyhavenId: id,
      polyhavenResolution: res,
    },
  });

  return {
    ok: true,
    asset: imported.asset,
    registry: imported.registry,
    resolution: res,
    bytes: buffer.length,
    sizeLabel: formatBytes(buffer.length),
    sourceUrl,
  };
}
