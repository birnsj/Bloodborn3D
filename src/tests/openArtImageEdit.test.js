import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  IMAGE_EDIT_OPS,
  applyImageEdit,
  revertImageEdits,
  sanitizeEditParams,
} from '../dev/image/imageEditSession.js';
import { stripEditRecipe } from '../editor/imageEdit/imageEditRecipe.js';
import { imageSourceFromOpenArt } from '../editor/imageEdit/imageEditLaunch.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('OpenArt image edit strip: recipes', () => {
  const size = { width: 1024, height: 512 };

  it('rotate and flip buttons give a one-change recipe', () => {
    expect(stripEditRecipe('rotate-right', {}, size).recipe.rotate).toBe(90);
    expect(stripEditRecipe('rotate-left', {}, size).recipe.rotate).toBe(270);
    expect(stripEditRecipe('flip-horizontal', {}, size).recipe.flipH).toBe(true);
    expect(stripEditRecipe('flip-vertical', {}, size).recipe.flipV).toBe(true);
  });

  it('crop to shape takes the largest centred area of that shape', () => {
    const { recipe, params } = stripEditRecipe('crop', { shape: '1:1' }, size);
    expect(params).toEqual({ shape: '1:1' });
    expect(recipe.crop.h).toBe(1);
    expect(recipe.crop.w).toBeCloseTo(0.5, 5);
    expect(recipe.crop.x).toBeCloseTo(0.25, 5);
  });

  it('refuses presses that would change nothing, with a readable reason', () => {
    expect(() => stripEditRecipe('crop', { shape: '2:1' }, size)).toThrow(/already that shape/);
    expect(() => stripEditRecipe('crop', { shape: 'free' }, size)).toThrow(/Pick a crop shape/);
    expect(() => stripEditRecipe('resize', { width: 1024, height: 512 }, size)).toThrow(/already the size/);
    expect(() => stripEditRecipe('resize', { width: 0, height: 5 }, size)).toThrow(/at least 1/);
    expect(() => stripEditRecipe('resize', { width: 99999, height: 5 }, size)).toThrow(/larger than/);
    expect(() => stripEditRecipe('adjust', {}, size)).toThrow(/Nothing to change/);
    expect(() => stripEditRecipe('explode', {}, size)).toThrow(/Unknown image edit/);
  });

  it('resize and adjust carry their values into the recipe and the saved summary', () => {
    const r = stripEditRecipe('resize', { width: 256, height: 128 }, size);
    expect(r.recipe.resize).toEqual({ width: 256, height: 128 });
    expect(r.params).toEqual({ width: 256, height: 128 });
    const a = stripEditRecipe('adjust', { brightness: 20, contrast: 500, saturation: -30 }, size);
    expect(a.recipe).toMatchObject({ brightness: 20, contrast: 100, saturation: -30 });
    expect(a.params).toEqual({ brightness: 20, contrast: 100, saturation: -30 });
  });
});

describe('OpenArt image edit strip: staging files', () => {
  const ID = 'stg_0123456789ab';
  let root;
  const png = (text) => Buffer.from(text);
  const meta = () => JSON.parse(fs.readFileSync(path.join(root, `${ID}.json`), 'utf8'));
  const writeStaging = (extra = {}) => {
    fs.writeFileSync(path.join(root, `${ID}.png`), 'original-bytes');
    fs.writeFileSync(path.join(root, `${ID}.json`), JSON.stringify({
      stagingId: ID, fileName: `${ID}.png`, relativePath: `${ID}.png`, ...extra,
    }));
  };

  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-image-edit-')); });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

  it('an edit writes a new file, keeps the original and records the edit', async () => {
    writeStaging();
    const res = await applyImageEdit({
      stagingId: ID, op: 'crop', params: { shape: '1:1' }, buffer: png('edit-1'), ext: '.png', stagingRoot: root,
    });
    expect(res.staging).toMatchObject({
      fileName: `${ID}.e1.png`, originalFileName: `${ID}.png`, editVersion: 1, bytes: 6,
    });
    expect(res.staging.edits).toHaveLength(1);
    expect(res.staging.edits[0]).toMatchObject({ op: 'crop', params: { shape: '1:1' } });
    expect(fs.readFileSync(path.join(root, `${ID}.png`), 'utf8')).toBe('original-bytes');
    expect(fs.readFileSync(path.join(root, `${ID}.e1.png`), 'utf8')).toBe('edit-1');
    expect(meta().fileName).toBe(`${ID}.e1.png`);
  });

  it('a second edit replaces the first edited copy but never the original', async () => {
    writeStaging();
    const base = { stagingId: ID, ext: '.png', stagingRoot: root };
    await applyImageEdit({ ...base, op: 'rotate-right', buffer: png('one') });
    await applyImageEdit({ ...base, op: 'flip-horizontal', buffer: png('two'), ext: '.jpg' });
    expect(meta()).toMatchObject({ fileName: `${ID}.e2.jpg`, originalFileName: `${ID}.png`, editVersion: 2 });
    expect(meta().edits.map((e) => e.op)).toEqual(['rotate-right', 'flip-horizontal']);
    expect(fs.existsSync(path.join(root, `${ID}.e1.png`))).toBe(false);
    expect(fs.existsSync(path.join(root, `${ID}.png`))).toBe(true);
  });

  it('revert restores the original and drops the edited copy', async () => {
    writeStaging();
    await applyImageEdit({
      stagingId: ID, op: 'adjust', buffer: png('edit'), ext: '.png', stagingRoot: root,
    });
    const res = await revertImageEdits({ stagingId: ID, stagingRoot: root });
    expect(res.staging).toMatchObject({ fileName: `${ID}.png`, editVersion: 0, edits: [] });
    expect(meta().originalFileName).toBeUndefined();
    expect(fs.existsSync(path.join(root, `${ID}.e1.png`))).toBe(false);
    // Reverting an unedited result is a harmless no-op.
    const again = await revertImageEdits({ stagingId: ID, stagingRoot: root });
    expect(again.staging.fileName).toBe(`${ID}.png`);
  });

  it('refuses bad ids, unknown ops, empty or unsupported files, and videos', async () => {
    writeStaging();
    const base = { stagingId: ID, op: 'crop', buffer: png('x'), ext: '.png', stagingRoot: root };
    await expect(applyImageEdit({ ...base, stagingId: '../escape' })).rejects.toMatchObject({ code: 'INVALID_STAGING_ID' });
    await expect(applyImageEdit({ ...base, op: 'explode' })).rejects.toMatchObject({ code: 'INVALID_OP' });
    await expect(applyImageEdit({ ...base, buffer: Buffer.alloc(0) })).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    await expect(applyImageEdit({ ...base, ext: '.exe' })).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    await expect(applyImageEdit({ ...base, stagingId: 'stg_ffffffffffff' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    fs.writeFileSync(path.join(root, `${ID}.mp4`), 'v');
    fs.writeFileSync(path.join(root, `${ID}.json`), JSON.stringify({ stagingId: ID, media: 'video', fileName: `${ID}.mp4` }));
    await expect(applyImageEdit(base)).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    expect(fs.existsSync(path.join(root, `${ID}.e1.png`))).toBe(false);
  });

  it('keeps only small plain parameters in the meta', () => {
    expect(sanitizeEditParams({ a: 1, b: 'x', c: true, d: { nested: 1 }, e: NaN, 'bad key': 3 }))
      .toEqual({ a: 1, b: 'x', c: true });
    expect(sanitizeEditParams(null)).toEqual({});
    expect(IMAGE_EDIT_OPS).toContain('dialog');
  });
});

describe('OpenArt image edit strip: wiring', () => {
  it('shows the tools automatically for an image result, next to the video tools', () => {
    const results = read('../editor/openart/OpenArtResults.jsx');
    expect(results).toMatch(/<OpenArtImageTools/);
    expect(results).toMatch(/<OpenArtVideoTools/);
    expect(results).toMatch(/IMAGE_TOOLS_MIN_CHROME_H/);
  });

  it('registers the dev API for localhost only, with no ffmpeg or network access', () => {
    expect(read('../../vite.config.js')).toMatch(/imageToolsApiPlugin\(\)/);
    const plugin = read('../../vite-plugins/imageToolsApi.js');
    expect(plugin).toMatch(/apply: 'serve'/);
    expect(plugin).toMatch(/isLocalDevHost\(req\)/);
    expect(plugin).toMatch(/LOCALHOST_ONLY/);
    expect(plugin).not.toMatch(/ffmpegRunner|ffmpegArgs|fetch\(|https:\/\//i);
  });

  it('the session module needs no React, DOM or ffmpeg', () => {
    const session = read('../dev/image/imageEditSession.js');
    expect(session).not.toMatch(/from 'react'|document\.|window\.|ffmpegRunner|ffmpegArgs/);
  });

  it('every help id the strip and dialog use exists', () => {
    const files = ['../editor/openart/OpenArtImageTools.jsx', '../editor/imageEdit/ImageEditDialog.jsx'];
    const ids = new Set();
    for (const f of files) {
      for (const m of read(f).matchAll(/['"`]((?:openart\.image|imageEdit)\.[A-Za-z]+)['"`]/g)) ids.add(m[1]);
    }
    const missing = [...ids].filter((id) => !HELP_CONTENT[id]);
    expect(missing).toEqual([]);
  });

  it('the strip uses control-level help only (no panel hover cards)', () => {
    const strip = read('../editor/openart/OpenArtImageTools.jsx');
    expect(strip).not.toMatch(/<div[^>]*helpProps/);
    expect(strip).not.toMatch(/<section[^>]*helpProps/);
  });

  it('Edit Image on an OpenArt result can apply back to the staged result', () => {
    const source = imageSourceFromOpenArt({
      previewUrl: '/api/x', fileName: 'stg_0123456789ab.jpg', stagingId: 'stg_0123456789ab',
    });
    expect(source).toMatchObject({ origin: 'openart', mime: 'image/jpeg', stagingId: 'stg_0123456789ab' });
    expect(typeof source.apply).toBe('function');
    expect(imageSourceFromOpenArt({ previewUrl: '/api/x' }).apply).toBeNull();
    expect(read('../editor/imageEdit/ImageEditDialog.jsx')).toMatch(/Apply to Result/);
  });
});
