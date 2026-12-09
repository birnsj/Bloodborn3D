/**
 * Backward-compatible Poly Haven client wrappers around the multi-site HDRI API.
 */
import {
  downloadHdri,
  fetchHdriFiles,
  fetchHdriSites,
  listHdriCatalog,
} from './hdriClient.js';

export function fetchPolyHavenCategories() {
  return fetchHdriSites('polyhaven');
}

export function listPolyHavenHdris({
  category = 'outdoor',
  search = '',
  limit = 48,
  offset = 0,
} = {}) {
  return listHdriCatalog({
    site: 'polyhaven',
    category,
    search,
    limit,
    offset,
  });
}

export function fetchPolyHavenFiles(id) {
  return fetchHdriFiles({ site: 'polyhaven', id });
}

export function downloadPolyHavenHdr({ id, resolution }) {
  return downloadHdri({ site: 'polyhaven', id, resolution });
}
