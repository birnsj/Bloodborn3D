import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyImageEdit, revertImageEdits, upscaleStagingImage } from '../dev/image/imageEditSession.js';
import { UPSCALE_MODEL, buildUpscaleArgv, detectUpscaler } from '../dev/image/upscaleRunner.js';
import {
  MATCH_PICTURE,
  RERENDER_PROMPT,
  aspectOptionsFromProps,
  closestAspect,
  pickResolution,
  rerenderFormValues,
} from '../editor/openart/openArtRerender.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('AI upscale: local Real-ESRGAN', () => {
  it('builds a plain argv with the photo model, the scale and PNG output', () => {
    expect(buildUpscaleArgv({ input: 'a.png', output: 'b.png', scale: 4, modelsDir: 'm' })).toEqual([
      '-i', 'a.png', '-o', 'b.png', '-n', UPSCALE_MODEL, '-s', '4', '-m', 'm', '-f', 'png',
    ]);
    expect(() => buildUpscaleArgv({ input: 'a', output: 'b', scale: 3, modelsDir: 'm' })).toThrow(/2x or 4x/);
    expect(() => buildUpscaleArgv({ input: '', output: 'b', scale: 2, modelsDir: 'm' })).toThrow(/Missing input/);
  });

  it('reports a missing program with a readable reason instead of throwing', async () => {
    const saved = { ...process.env };
    try {
      process.env.REALESRGAN_PATH = path.join(os.tmpdir(), 'no-such-upscaler.exe');
      process.env.LOCALAPPDATA = path.join(os.tmpdir(), 'no-such-localappdata');
      process.env.PATH = '';
      const status = await detectUpscaler({ force: true });
      expect(status).toMatchObject({ ok: false, code: 'UPSCALER_MISSING' });
      expect(status.error).toMatch(/REALESRGAN_PATH/);
    } finally {
      process.env = saved;
    }
  });
});

describe('AI upscale: staging files', () => {
  const ID = 'stg_0123456789ab';
  let root;
  const meta = () => JSON.parse(fs.readFileSync(path.join(root, `${ID}.json`), 'utf8'));
  const writeStaging = (file = `${ID}.jpg`) => {
    fs.writeFileSync(path.join(root, file), 'original');
    fs.writeFileSync(path.join(root, `${ID}.json`), JSON.stringify({ stagingId: ID, fileName: file }));
  };
  const fakeRun = (calls) => async ({ input, output, scale }) => {
    calls.push({ input: path.basename(input), output: path.basename(output), scale });
    fs.writeFileSync(output, `upscaled-${scale}`);
  };

  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-upscale-')); });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

  it('upscales the current picture into a new PNG and records it as an edit', async () => {
    writeStaging();
    const calls = [];
    const res = await upscaleStagingImage({ stagingId: ID, scale: 4, stagingRoot: root, run: fakeRun(calls) });
    expect(calls).toEqual([{ input: `${ID}.jpg`, output: `${ID}.e1.png`, scale: 4 }]);
    expect(res.staging).toMatchObject({ fileName: `${ID}.e1.png`, originalFileName: `${ID}.jpg`, editVersion: 1 });
    expect(res.staging.edits[0]).toMatchObject({ op: 'upscale', params: { scale: 4, model: UPSCALE_MODEL } });
    expect(fs.readFileSync(path.join(root, `${ID}.jpg`), 'utf8')).toBe('original');
  });

  it('upscales the latest edit, not the original, and Revert still restores the original', async () => {
    writeStaging(`${ID}.png`);
    await applyImageEdit({ stagingId: ID, op: 'rotate-right', buffer: Buffer.from('rot'), ext: '.png', stagingRoot: root });
    const calls = [];
    await upscaleStagingImage({ stagingId: ID, scale: 2, stagingRoot: root, run: fakeRun(calls) });
    expect(calls[0].input).toBe(`${ID}.e1.png`);
    expect(fs.existsSync(path.join(root, `${ID}.e1.png`))).toBe(false);
    await revertImageEdits({ stagingId: ID, stagingRoot: root });
    expect(meta()).toMatchObject({ fileName: `${ID}.png`, editVersion: 0, edits: [] });
    expect(fs.existsSync(path.join(root, `${ID}.e2.png`))).toBe(false);
  });

  it('a failed upscale leaves the staged picture and meta as they were', async () => {
    writeStaging();
    const failing = async ({ output }) => {
      fs.writeFileSync(output, 'partial');
      throw Object.assign(new Error('gpu fell over'), { code: 'UPSCALE_FAILED' });
    };
    await expect(upscaleStagingImage({ stagingId: ID, scale: 2, stagingRoot: root, run: failing }))
      .rejects.toThrow(/gpu fell over/);
    expect(meta().fileName).toBe(`${ID}.jpg`);
    expect(fs.existsSync(path.join(root, `${ID}.e1.png`))).toBe(false);
  });

  it('refuses other scales, GIFs, and the upscale op on the upload route', async () => {
    writeStaging();
    const run = fakeRun([]);
    await expect(upscaleStagingImage({ stagingId: ID, scale: 3, stagingRoot: root, run })).rejects.toMatchObject({ code: 'INVALID_PARAMS' });
    writeStaging(`${ID}.gif`);
    await expect(upscaleStagingImage({ stagingId: ID, scale: 2, stagingRoot: root, run })).rejects.toThrow(/PNG, JPEG and WebP/);
    await expect(applyImageEdit({ stagingId: ID, op: 'upscale', buffer: Buffer.from('x'), ext: '.png', stagingRoot: root }))
      .rejects.toMatchObject({ code: 'INVALID_OP' });
  });
});

describe('AI upscale: OpenArt re-render set-up (paid, never submitted here)', () => {
  it('matches the asked size to the model, whatever its spelling, or falls back to its largest', () => {
    expect(pickResolution(['1K', '2K', '4K'], '4K')).toEqual({ value: '4K', exact: true });
    expect(pickResolution(['1k', '2k', '4k'], '4K')).toEqual({ value: '4k', exact: true });
    expect(pickResolution(['1K', '2K', '4K'], '8K')).toEqual({ value: '4K', exact: false });
    expect(pickResolution(['2k', '4k', '8k'], '8K')).toEqual({ value: '8k', exact: true });
    expect(pickResolution(['low', 'high'], '4K')).toBeNull();
    expect(pickResolution(undefined, '4K')).toBeNull();
  });

  it('keeps the picture shape by picking the closest listed aspect ratio', () => {
    const opts = ['auto', '21:9', '16:9', '3:2', '4:3', '1:1', '3:4', '9:16'];
    expect(closestAspect(opts, 1024, 1024)).toBe('1:1');
    expect(closestAspect(opts, 1920, 1080)).toBe('16:9');
    expect(closestAspect(opts, 2048, 1024)).toBe('16:9');
    expect(closestAspect(opts, 768, 1024)).toBe('3:4');
    expect(closestAspect(opts, 0, 10)).toBeNull();
  });

  it('asks for one picture, turns off prompt rewriting, and explains any compromise', () => {
    const props = {
      resolution: { enum: ['1K', '2K', '4K'] },
      aspectRatio: { enum: ['16:9', '1:1'] },
      imageCount: { type: 'integer' },
      autoEnhancePrompt: { type: 'boolean' },
    };
    const { values, notes } = rerenderFormValues(props, { target: '8K', width: 512, height: 512 });
    expect(values).toEqual({ resolution: '4K', aspectRatio: '1:1', imageCount: 1, autoEnhancePrompt: false });
    expect(notes.join(' ')).toMatch(/no 8K; set to 4K/);
    expect(notes.join(' ')).not.toMatch(/closest/);
    const wide = rerenderFormValues(props, { target: '4K', width: 2048, height: 1024 });
    expect(wide.values.aspectRatio).toBe('16:9');
    expect(wide.notes.join(' ')).toMatch(/set to 16:9, the closest/);
    const bare = rerenderFormValues({ aspect_ratio: { enum: ['1:1'] } }, { target: '4K', width: 1, height: 1 });
    expect(bare.values).toEqual({ aspect_ratio: '1:1' });
    expect(bare.notes.join(' ')).toMatch(/check the size/);
    expect(RERENDER_PROMPT).toMatch(/Reproduce it exactly/);
  });

  it('uses a chosen aspect ratio when the model offers it, and says what it did otherwise', () => {
    const props = { aspectRatio: { enum: ['auto', '16:9', '1:1', '9:16'] }, resolution: { enum: ['4K'] } };
    expect(aspectOptionsFromProps(props)).toEqual({ key: 'aspectRatio', options: ['16:9', '1:1', '9:16'] });
    expect(aspectOptionsFromProps({ aspect_ratio: { enum: ['1:1'] } }).key).toBe('aspect_ratio');
    expect(aspectOptionsFromProps({})).toEqual({ key: null, options: [] });

    const same = rerenderFormValues(props, { aspect: '1:1', width: 512, height: 512 });
    expect(same.values.aspectRatio).toBe('1:1');
    expect(same.notes).toEqual([]);

    const reframe = rerenderFormValues(props, { aspect: '9:16', width: 512, height: 512 });
    expect(reframe.values.aspectRatio).toBe('9:16');
    expect(reframe.notes.join(' ')).toMatch(/Aspect set to 9:16.*reframe/);

    const missing = rerenderFormValues(props, { aspect: '21:9', width: 1920, height: 1080 });
    expect(missing.values.aspectRatio).toBe('16:9');
    expect(missing.notes.join(' ')).toMatch(/no 21:9; set to 16:9/);

    const match = rerenderFormValues(props, { aspect: MATCH_PICTURE, width: 1080, height: 1920 });
    expect(match.values.aspectRatio).toBe('9:16');

    const none = rerenderFormValues({ resolution: { enum: ['4K'] } }, { aspect: '1:1', width: 1, height: 1 });
    expect(none.values.aspectRatio).toBeUndefined();
    expect(none.notes.join(' ')).toMatch(/no aspect ratio setting/);
  });

  it('the strip offers an aspect choice fed by the selected model', () => {
    expect(read('../editor/openart/OpenArtImageTools.jsx')).toMatch(/aria-label="Re-render aspect ratio"/);
    expect(read('../editor/openart/OpenArtResults.jsx')).toMatch(/aspectOptions=\{rerenderAspects\}/);
    expect(HELP_CONTENT['openart.image.rerenderAspect']).toBeTruthy();
  });

  it('only fills in the controls: the spend still goes through Estimate and Generate', () => {
    const edit = read('../editor/openart/openArtImageEdit.js');
    expect(edit).toMatch(/openArtApplySeed\(/);
    expect(edit).not.toMatch(/openArtGenerate|openArtEstimate|confirmSpend/);
  });
});

describe('Image edit: help and docs stay in step', () => {
  it('the Edit Image encyclopedia entry covers the OpenArt strip, upscale and re-render', async () => {
    const { ENCYCLOPEDIA_ENTRIES } = await import('../ui/hoverHelp/encyclopedia.js');
    const entry = ENCYCLOPEDIA_ENTRIES.find((e) => e.id === 'edit-image');
    expect(entry).toBeTruthy();
    expect(entry.body).toMatch(/Apply to Result/);
    expect(entry.body).toMatch(/AI upscale|upscale/);
    expect(entry.body).toMatch(/Re-render with OpenArt/);
  });

  it('the roadmap and the acceptance doc describe the image work and its paid boundary', () => {
    const roadmap = read('../../docs/ROADMAP.md');
    expect(roadmap).toMatch(/ACCEPTANCE_IMAGE_EDIT\.md/);
    expect(roadmap).toMatch(/Re-render with OpenArt/);
    const acceptance = read('../../docs/ACCEPTANCE_IMAGE_EDIT.md');
    expect(acceptance).toMatch(/Upscale row/);
    expect(acceptance).toMatch(/never submits by itself/);
  });
});

describe('AI upscale: wiring', () => {
  it('the strip offers 2x / 4x free upscale and the OpenArt re-render, with help for each', () => {
    const strip = read('../editor/openart/OpenArtImageTools.jsx');
    expect(strip).toMatch(/aria-label="Upscale"/);
    expect(strip).toMatch(/Re-render with OpenArt/);
    for (const id of ['openart.image.upscale2', 'openart.image.upscale4', 'openart.image.rerenderSize', 'openart.image.rerender']) {
      expect(HELP_CONTENT[id]).toBeTruthy();
    }
  });

  it('the API exposes status and upscale on the localhost-only image tools route', () => {
    const plugin = read('../../vite-plugins/imageToolsApi.js');
    expect(plugin).toMatch(/action === 'upscale-status'/);
    expect(plugin).toMatch(/action === 'upscale'/);
    expect(plugin).toMatch(/isLocalDevHost\(req\)/);
  });

  it('the runner never uses a shell', () => {
    const runner = read('../dev/image/upscaleRunner.js');
    expect(runner).toMatch(/shell: false/);
    expect(runner).not.toMatch(/exec\(|execSync|shell: true/);
  });
});
