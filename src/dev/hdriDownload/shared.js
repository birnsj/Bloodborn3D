/** Shared helpers for localhost CC0 HDRI downloads (Poly Haven, ambientCG). */

export const HDRI_RESOLUTIONS = ['1k', '2k', '4k'];
export const HDRI_PAGE_SIZE = 48;
/** Soft cap — allows typical ambientCG 4k ZIPs. */
export const HDRI_DOWNLOAD_LIMIT = 160 * 1024 * 1024;

export const HDRI_SITES = [
  {
    id: 'polyhaven',
    label: 'Poly Haven',
    license: 'CC0',
    url: 'https://polyhaven.com',
    resolutions: ['1k', '2k', '4k'],
    categories: [
      { id: 'outdoor', label: 'Outdoor' },
      { id: 'indoor', label: 'Indoor' },
      { id: 'skies', label: 'Skies' },
      { id: 'night', label: 'Night' },
      { id: 'overcast', label: 'Overcast' },
      { id: 'sunrise-sunset', label: 'Sunrise / sunset' },
      { id: 'studio', label: 'Studio' },
      { id: 'nature', label: 'Nature' },
      { id: 'urban', label: 'Urban' },
    ],
    defaultCategory: 'outdoor',
  },
  {
    id: 'ambientcg',
    label: 'ambientCG',
    license: 'CC0',
    url: 'https://ambientcg.com',
    resolutions: ['1k', '2k', '4k'],
    categories: [
      { id: 'all', label: 'All' },
      { id: 'sky', label: 'Sky' },
      { id: 'night', label: 'Night' },
      { id: 'indoor', label: 'Indoor' },
      { id: 'outdoor', label: 'Outdoor' },
      { id: 'studio', label: 'Studio' },
    ],
    defaultCategory: 'all',
  },
];

export function getHdriSite(id) {
  return HDRI_SITES.find((s) => s.id === id) || null;
}

export function normalizeResolution(value) {
  const r = String(value || '').trim().toLowerCase();
  return HDRI_RESOLUTIONS.includes(r) ? r : null;
}

export function formatBytes(n) {
  const bytes = Number(n) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function resolutionChoice(resolution, size, url) {
  const bytes = Number(size) || 0;
  return {
    resolution,
    size: bytes,
    sizeLabel: formatBytes(bytes),
    url: url || null,
    tooLarge: bytes > HDRI_DOWNLOAD_LIMIT,
  };
}
