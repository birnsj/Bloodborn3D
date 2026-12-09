import { describe, expect, it, vi, afterEach } from 'vitest';
import { extractHdrFromZip } from '../dev/hdriDownload/zipHdrExtract.js';
import {
  downloadAmbientCgHdr,
  listAmbientCgHdris,
} from '../dev/hdriDownload/ambientCgHdr.js';
import { listHdriCatalog, listHdriSites } from '../dev/hdriDownload/catalog.js';
import { HDRI_SITES } from '../dev/hdriDownload/shared.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function buildStoredZip(entries) {
  // Minimal ZIP with stored (method 0) entries.
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data);
    const local = Buffer.alloc(30 + name.length + data.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8); // method stored
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);
    data.copy(local, 30 + name.length);
    locals.push(local);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centrals.push(central);
    offset += local.length;
  }
  const localBlob = Buffer.concat(locals);
  const centralBlob = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBlob.length, 12);
  eocd.writeUInt32LE(localBlob.length, 16);
  return Buffer.concat([localBlob, centralBlob, eocd]);
}

describe('zipHdrExtract', () => {
  it('prefers an _HDR.exr entry from a stored ZIP', () => {
    const zip = buildStoredZip([
      { name: 'readme.txt', data: 'hi' },
      { name: 'Sky_1K_HDR.exr', data: 'EXRDATA' },
      { name: 'Sky_1K_TONEMAPPED.jpg', data: 'JPG' },
    ]);
    const extracted = extractHdrFromZip(zip);
    expect(extracted.fileName).toBe('Sky_1K_HDR.exr');
    expect(extracted.buffer.toString()).toBe('EXRDATA');
  });
});

describe('ambientCG catalog', () => {
  it('lists HDRIs from the ambientCG assets payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        totalResults: 1,
        assets: [{
          id: 'EveningSkyHDRI001',
          title: 'Evening Sky HDRI 001',
          tags: ['sky', 'evening'],
          thumbnails: { '128-PNG': 'https://example.test/t.png' },
        }],
      }),
    })));
    const listed = await listAmbientCgHdris({ category: 'sky', limit: 48, offset: 0 });
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0].id).toBe('EveningSkyHDRI001');
    expect(listed.site).toBe('ambientcg');
    expect(String(fetch.mock.calls[0][0])).toContain('type=hdri');
    expect(String(fetch.mock.calls[0][0])).toContain('q=sky');
  });

  it('downloads a ZIP, extracts the EXR, and imports it', async () => {
    const zip = buildStoredZip([
      { name: 'EveningSkyHDRI001_1K_HDR.exr', data: Buffer.from([0x76, 0x2f, 0x31, 0x01]) },
    ]);
    const importTextureBuffer = vi.fn(async () => ({
      ok: true,
      asset: { id: 'tex_acg', name: 'Evening Sky HDRI 001 (ambientCG 1k)' },
      registry: { assets: [] },
    }));
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('/api/v3/assets')) {
        return {
          ok: true,
          json: async () => ({
            assets: [{
              id: 'EveningSkyHDRI001',
              title: 'Evening Sky HDRI 001',
              downloads: [
                { attributes: '1K', extension: 'zip', url: 'https://ambientcg.com/get?file=x_1K.zip', size: zip.length },
              ],
            }],
          }),
        };
      }
      if (String(url).includes('get?file=')) {
        return { ok: true, arrayBuffer: async () => zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) };
      }
      throw new Error(`unexpected ${url}`);
    }));
    const result = await downloadAmbientCgHdr({
      id: 'EveningSkyHDRI001',
      resolution: '1k',
      importTextureBuffer,
    });
    expect(result.asset.id).toBe('tex_acg');
    expect(importTextureBuffer.mock.calls[0][1]).toBe('EveningSkyHDRI001_1K_HDR.exr');
    expect(importTextureBuffer.mock.calls[0][2].extraMeta.ambientcgId).toBe('EveningSkyHDRI001');
  });
});

describe('multi-site catalog', () => {
  it('exposes Poly Haven and ambientCG and routes list by site', async () => {
    expect(listHdriSites().sites.map((s) => s.id)).toEqual(['polyhaven', 'ambientcg']);
    expect(HDRI_SITES.map((s) => s.id)).toEqual(['polyhaven', 'ambientcg']);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        totalResults: 0,
        assets: [],
      }),
    })));
    const listed = await listHdriCatalog({ site: 'ambientcg', category: 'all' });
    expect(listed.site).toBe('ambientcg');
  });
});
