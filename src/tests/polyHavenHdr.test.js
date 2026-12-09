import { describe, expect, it, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  POLYHAVEN_DOWNLOAD_LIMIT,
  POLYHAVEN_RESOLUTIONS,
  downloadPolyHavenHdr,
  formatBytes,
  getPolyHavenHdrFiles,
  isPolyHavenId,
  listPolyHavenHdris,
  normalizeResolution,
  thumbUrl,
} from '../dev/polyhaven/polyHavenHdr.js';

const ROOT = process.cwd();
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('polyHavenHdr helpers', () => {
  it('accepts stable ids and resolutions', () => {
    expect(isPolyHavenId('dikhololo_night')).toBe(true);
    expect(isPolyHavenId('../etc')).toBe(false);
    expect(normalizeResolution('2K')).toBe('2k');
    expect(normalizeResolution('8k')).toBe(null);
    expect(POLYHAVEN_RESOLUTIONS).toEqual(['1k', '2k', '4k']);
    expect(thumbUrl('qwantani_noon')).toContain('qwantani_noon');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('lists HDRIs from the Poly Haven assets payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        alpha: {
          name: 'Alpha Sky',
          categories: ['outdoor'],
          tags: ['day'],
          download_count: 10,
          max_resolution: '8k',
        },
        beta: {
          name: 'Beta Night',
          categories: ['night'],
          tags: ['stars'],
          download_count: 99,
          max_resolution: '16k',
        },
      }),
    })));
    const listed = await listPolyHavenHdris({ category: 'outdoor', search: 'night' });
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0].id).toBe('beta');
    expect(listed.items[0].thumbUrl).toContain('beta');
    expect(listed.hasMore).toBe(false);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('assets?t=hdris&c=outdoor'),
      expect.any(Object),
    );
  });

  it('pages list results with offset', async () => {
    const payload = {};
    for (let i = 0; i < 5; i += 1) {
      payload[`sky_${i}`] = {
        name: `Sky ${i}`,
        categories: ['skies'],
        tags: [],
        download_count: 100 - i,
      };
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => payload,
    })));
    const page1 = await listPolyHavenHdris({ category: 'skies', limit: 2, offset: 0 });
    expect(page1.items.map((i) => i.id)).toEqual(['sky_0', 'sky_1']);
    expect(page1.total).toBe(5);
    expect(page1.hasMore).toBe(true);
    const page2 = await listPolyHavenHdris({ category: 'skies', limit: 2, offset: 2 });
    expect(page2.items.map((i) => i.id)).toEqual(['sky_2', 'sky_3']);
    expect(page2.hasMore).toBe(true);
  });

  it('reads offered HDR resolutions and sizes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        hdri: {
          '1k': { hdr: { size: 1000, url: 'https://example.test/a_1k.hdr' } },
          '2k': { hdr: { size: 2000, url: 'https://example.test/a_2k.hdr' } },
          '8k': { hdr: { size: 9000, url: 'https://example.test/a_8k.hdr' } },
        },
      }),
    })));
    const files = await getPolyHavenHdrFiles('alpha');
    expect(files.resolutions.map((r) => r.resolution)).toEqual(['1k', '2k']);
    expect(files.resolutions[0].size).toBe(1000);
  });

  it('downloads an HDR and imports it through importTextureBuffer', async () => {
    const hdrBytes = Buffer.from('#?RADIANCE\n');
    const importTextureBuffer = vi.fn(async () => ({
      ok: true,
      asset: { id: 'tex_test', name: 'Alpha Sky (Poly Haven 1k)' },
      registry: { assets: [] },
    }));
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('/files/')) {
        return {
          ok: true,
          json: async () => ({
            hdri: {
              '1k': { hdr: { size: hdrBytes.length, url: 'https://dl.example/a_1k.hdr' } },
            },
          }),
        };
      }
      if (String(url).includes('/info/')) {
        return { ok: true, json: async () => ({ name: 'Alpha Sky' }) };
      }
      if (String(url).includes('dl.example')) {
        return { ok: true, arrayBuffer: async () => hdrBytes.buffer.slice(hdrBytes.byteOffset, hdrBytes.byteOffset + hdrBytes.byteLength) };
      }
      throw new Error(`unexpected fetch ${url}`);
    }));

    const result = await downloadPolyHavenHdr({
      id: 'alpha',
      resolution: '1k',
      importTextureBuffer,
    });
    expect(result.asset.id).toBe('tex_test');
    expect(importTextureBuffer).toHaveBeenCalledOnce();
    const [, originalName, opts] = importTextureBuffer.mock.calls[0];
    expect(originalName).toBe('alpha_1k.hdr');
    expect(opts.maxBytes).toBe(POLYHAVEN_DOWNLOAD_LIMIT);
    expect(opts.extraMeta.polyhavenId).toBe('alpha');
    expect(opts.extraMeta.license).toBe('CC0');
  });

  it('refuses an invalid id before network', async () => {
    await expect(downloadPolyHavenHdr({
      id: '../x',
      resolution: '1k',
      importTextureBuffer: vi.fn(),
    })).rejects.toMatchObject({ code: 'BAD_ID' });
  });
});

describe('polyHaven wiring', () => {
  it('mounts Download HDRI in the Skybox sidebar and sets the image', () => {
    const workspace = read('src/editor/skybox/SkyboxWorkspace.jsx');
    expect(workspace).toContain("import { DownloadSkySection } from './DownloadSkySection.jsx'");
    expect(workspace).toContain('<DownloadSkySection onDownloaded={(asset) => patchDraft({ imageAssetId: asset.id })} />');
  });

  it('registers the localhost multi-site HDRI plugin and client actions', () => {
    const plugin = read('vite-plugins/hdriApi.js');
    expect(plugin).toContain("action === 'list'");
    expect(plugin).toContain("action === 'download'");
    expect(plugin).toContain('LOCALHOST_ONLY');
    expect(plugin).toContain("'/api/hdri'");
    const vite = read('vite.config.js');
    expect(vite).toContain('hdriApiPlugin()');
    const client = read('src/io/hdriClient.js');
    expect(client).toContain("hdriFetch('list'");
    expect(client).toContain("hdriFetch('download'");
  });

  it('UI has a site dropdown for Poly Haven and ambientCG', () => {
    const section = read('src/editor/skybox/DownloadSkySection.jsx');
    expect(section).toContain("id: 'polyhaven'");
    expect(section).toContain("id: 'ambientcg'");
    expect(section).not.toContain('lazytextures');
    expect(section).toContain('onSiteChange');
    expect(section).toContain('Load more');
    expect(section).toContain('onCategoryChange');
    expect(section).toContain('refreshRegistry');
    expect(section).toContain('Project Content/Environments');
  });
});
