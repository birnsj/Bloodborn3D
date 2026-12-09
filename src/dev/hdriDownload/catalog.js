/**
 * Multi-site HDRI catalog dispatcher for the Skybox download UI.
 */
import {
  downloadAmbientCgHdr,
  getAmbientCgHdrFiles,
  listAmbientCgHdris,
} from './ambientCgHdr.js';
import {
  downloadPolyHavenHdr,
  getPolyHavenHdrFiles,
  listPolyHavenHdris,
} from '../polyhaven/polyHavenHdr.js';
import { HDRI_SITES, getHdriSite } from './shared.js';

export function listHdriSites() {
  return {
    ok: true,
    sites: HDRI_SITES,
  };
}

export async function listHdriCatalog({
  site = 'polyhaven',
  category,
  search = '',
  limit,
  offset = 0,
} = {}) {
  const meta = getHdriSite(site);
  if (!meta) {
    const err = new Error(`Unknown HDRI site: ${site}`);
    err.code = 'BAD_SITE';
    throw err;
  }
  const cat = category == null || category === '' ? meta.defaultCategory : category;
  if (site === 'polyhaven') {
    const result = await listPolyHavenHdris({ category: cat, search, limit, offset });
    return { ...result, site, ok: true };
  }
  if (site === 'ambientcg') {
    return listAmbientCgHdris({ category: cat, search, limit, offset });
  }
  const err = new Error(`Unknown HDRI site: ${site}`);
  err.code = 'BAD_SITE';
  throw err;
}

export async function getHdriCatalogFiles({ site = 'polyhaven', id }) {
  if (site === 'polyhaven') {
    const result = await getPolyHavenHdrFiles(id);
    return { ...result, site, ok: true };
  }
  if (site === 'ambientcg') return getAmbientCgHdrFiles(id);
  const err = new Error(`Unknown HDRI site: ${site}`);
  err.code = 'BAD_SITE';
  throw err;
}

export async function downloadHdriCatalog({
  site = 'polyhaven',
  id,
  resolution,
  importTextureBuffer,
}) {
  if (site === 'polyhaven') {
    const result = await downloadPolyHavenHdr({ id, resolution, importTextureBuffer });
    return { ...result, site, ok: true };
  }
  if (site === 'ambientcg') {
    return downloadAmbientCgHdr({ id, resolution, importTextureBuffer });
  }
  const err = new Error(`Unknown HDRI site: ${site}`);
  err.code = 'BAD_SITE';
  throw err;
}
