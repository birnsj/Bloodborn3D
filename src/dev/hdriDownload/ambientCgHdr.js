/**
 * ambientCG CC0 HDRI browse/download. Packs come as ZIP; we extract the HDR/EXR.
 */
import {
  HDRI_DOWNLOAD_LIMIT,
  HDRI_PAGE_SIZE,
  formatBytes,
  normalizeResolution,
  resolutionChoice,
} from './shared.js';
import { extractHdrFromZip } from './zipHdrExtract.js';

export const AMBIENTCG_API = 'https://ambientcg.com/api/v3/assets';
export const AMBIENTCG_SITE = 'https://ambientcg.com';

const UA = { 'User-Agent': 'BloodBound3D/0.1 (Skybox ambientCG download; localhost editor)' };
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;

export function isAmbientCgId(id) {
  return typeof id === 'string' && ID_RE.test(id.trim());
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) {
    const err = new Error(`ambientCG ${res.status}`);
    err.code = 'AMBIENTCG_HTTP';
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function attributeToResolution(attributes) {
  const m = String(attributes || '').trim().toUpperCase().match(/^(\d+)K$/);
  if (!m) return null;
  return normalizeResolution(`${m[1]}k`);
}

export async function listAmbientCgHdris({
  category = 'all',
  search = '',
  limit = HDRI_PAGE_SIZE,
  offset = 0,
} = {}) {
  const pageSize = Math.min(Math.max(Number(limit) || HDRI_PAGE_SIZE, 1), 100);
  const start = Math.max(0, Number(offset) || 0);
  const parts = ['type=hdri', 'sort=popular', `limit=${pageSize}`, `offset=${start}`, 'include=downloads,thumbnails,tags,title'];
  const qParts = [];
  const cat = String(category || '').trim().toLowerCase();
  if (cat && cat !== 'all') qParts.push(cat);
  const needle = String(search || '').trim();
  if (needle) qParts.push(needle);
  if (qParts.length) parts.push(`q=${encodeURIComponent(qParts.join(' '))}`);

  const raw = await fetchJson(`${AMBIENTCG_API}?${parts.join('&')}`);
  const assets = Array.isArray(raw?.assets) ? raw.assets : [];
  const total = Number(raw?.totalResults) || assets.length;
  const items = assets.map((asset) => {
    const id = asset.id;
    return {
      id,
      name: asset.title || id,
      categories: [],
      tags: Array.isArray(asset.tags) ? asset.tags : [],
      downloadCount: 0,
      thumbUrl: asset.thumbnails?.['128-JPG-242424']
        || asset.thumbnails?.['128-PNG']
        || asset.thumbnails?.['128-WEBP']
        || '',
      pageUrl: `${AMBIENTCG_SITE}/a/${encodeURIComponent(id)}`,
    };
  });
  return {
    ok: true,
    site: 'ambientcg',
    category: cat || 'all',
    search: needle,
    total,
    offset: start,
    limit: pageSize,
    hasMore: start + items.length < total,
    items,
  };
}

function resolutionsFromDownloads(downloads) {
  const byRes = new Map();
  for (const dl of downloads || []) {
    if (String(dl.extension || '').toLowerCase() !== 'zip') continue;
    const res = attributeToResolution(dl.attributes);
    if (!res || !['1k', '2k', '4k'].includes(res)) continue;
    byRes.set(res, resolutionChoice(res, dl.size, dl.url));
  }
  return ['1k', '2k', '4k'].map((r) => byRes.get(r)).filter(Boolean);
}

export async function getAmbientCgHdrFiles(id) {
  if (!isAmbientCgId(id)) {
    const err = new Error('Invalid ambientCG asset id');
    err.code = 'BAD_ID';
    throw err;
  }
  const raw = await fetchJson(
    `${AMBIENTCG_API}?type=hdri&q=${encodeURIComponent(id)}&include=downloads,title&limit=1`,
  );
  const asset = (raw?.assets || []).find((a) => a.id === id) || raw?.assets?.[0];
  if (!asset || asset.id !== id) {
    const err = new Error(`ambientCG asset not found: ${id}`);
    err.code = 'NOT_FOUND';
    throw err;
  }
  return {
    ok: true,
    site: 'ambientcg',
    id,
    name: asset.title || id,
    resolutions: resolutionsFromDownloads(asset.downloads),
  };
}

export async function downloadAmbientCgHdr({ id, resolution, importTextureBuffer }) {
  if (!isAmbientCgId(id)) {
    const err = new Error('Invalid ambientCG asset id');
    err.code = 'BAD_ID';
    throw err;
  }
  const res = normalizeResolution(resolution);
  if (!res || !['1k', '2k', '4k'].includes(res)) {
    const err = new Error('Resolution must be 1k, 2k, or 4k for ambientCG');
    err.code = 'BAD_RESOLUTION';
    throw err;
  }
  if (typeof importTextureBuffer !== 'function') {
    const err = new Error('importTextureBuffer is required');
    err.code = 'MISCONFIGURED';
    throw err;
  }

  const fileInfo = await getAmbientCgHdrFiles(id);
  const pick = fileInfo.resolutions.find((r) => r.resolution === res);
  if (!pick?.url) {
    const err = new Error(`No ${res} ZIP for ${id}`);
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (pick.tooLarge) {
    const err = new Error(
      `${res} ZIP is ${pick.sizeLabel} (limit ${formatBytes(HDRI_DOWNLOAD_LIMIT)}). Choose a smaller size.`,
    );
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }

  const dl = await fetch(pick.url, { headers: UA });
  if (!dl.ok) {
    const err = new Error(`ambientCG download failed (${dl.status})`);
    err.code = 'AMBIENTCG_HTTP';
    err.status = dl.status;
    throw err;
  }
  const zipBuffer = Buffer.from(await dl.arrayBuffer());
  if (zipBuffer.length > HDRI_DOWNLOAD_LIMIT) {
    const err = new Error(`Downloaded ZIP exceeds ${formatBytes(HDRI_DOWNLOAD_LIMIT)}`);
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }
  const extracted = extractHdrFromZip(zipBuffer);
  if (extracted.buffer.length > HDRI_DOWNLOAD_LIMIT) {
    const err = new Error(`Extracted HDR exceeds ${formatBytes(HDRI_DOWNLOAD_LIMIT)}`);
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }

  const sourceUrl = `${AMBIENTCG_SITE}/a/${id}`;
  const imported = await importTextureBuffer(extracted.buffer, extracted.fileName || `${id}_${res}.exr`, {
    name: `${fileInfo.name} (ambientCG ${res})`,
    tags: ['environment', 'hdri', 'ambientcg', 'cc0', 'downloaded'],
    maxBytes: HDRI_DOWNLOAD_LIMIT,
    extraMeta: {
      skyImage: true,
      source: sourceUrl,
      license: 'CC0',
      attribution: `ambientCG — ${id} (${res})`,
      ambientcgId: id,
      ambientcgResolution: res,
    },
  });

  return {
    ok: true,
    site: 'ambientcg',
    asset: imported.asset,
    registry: imported.registry,
    resolution: res,
    bytes: extracted.buffer.length,
    sizeLabel: formatBytes(extracted.buffer.length),
    sourceUrl,
  };
}
