import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { applyImageEdit, upscalePictureBuffer } from '../dev/image/imageEditSession.js';
import { UPSCALE_MODEL, buildUpscaleArgv, detectUpscaler } from '../dev/image/upscaleRunner.js';
import {
  PAID_UPSCALE_SIZES,
  UPSCALE_SCALES,
  freeUpscaleBlockedReason,
  paidUpscaleNotice,
  pictureRatioLabel,
  upscaleDoneText,
} from '../editor/imageEdit/imageUpscale.js';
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
    expect(() => buildUpscaleArgv({ input: 'a', output: 'b', scale: 3, modelsDir: 'm' })).toThrow(/4x/);
    expect(() => buildUpscaleArgv({ input: '', output: 'b', scale: 4, modelsDir: 'm' })).toThrow(/Missing input/);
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

describe('AI upscale: a picture sent from the Edit Image window', () => {
  let tempRoot;
  beforeEach(() => { tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-upscale-test-')); });
  afterEach(() => { fs.rmSync(tempRoot, { recursive: true, force: true }); });

  const fakeRun = (calls, { throwWith = null } = {}) => async ({ input, output, scale }) => {
    calls.push({ input: path.basename(input), output: path.basename(output), scale, sent: fs.readFileSync(input, 'utf8') });
    fs.writeFileSync(output, `upscaled-${scale}`);
    if (throwWith) throw throwWith;
  };

  it('writes the picture to a temporary file, runs the upscaler and returns the bigger PNG', async () => {
    const calls = [];
    const res = await upscalePictureBuffer({
      buffer: Buffer.from('picture'), ext: '.png', scale: 4, run: fakeRun(calls), tempRoot,
    });
    expect(calls).toEqual([{ input: 'in.png', output: 'out.png', scale: 4, sent: 'picture' }]);
    expect(res).toMatchObject({ ok: true, scale: 4, model: UPSCALE_MODEL });
    expect(res.buffer.toString('utf8')).toBe('upscaled-4');
  });

  it('leaves nothing behind, on success or on failure', async () => {
    await upscalePictureBuffer({
      buffer: Buffer.from('p'), ext: '.jpg', scale: 4, run: fakeRun([]), tempRoot,
    });
    expect(fs.readdirSync(tempRoot)).toEqual([]);
    const boom = Object.assign(new Error('gpu fell over'), { code: 'UPSCALE_FAILED' });
    await expect(upscalePictureBuffer({
      buffer: Buffer.from('p'), ext: '.png', scale: 4, run: fakeRun([], { throwWith: boom }), tempRoot,
    })).rejects.toThrow(/gpu fell over/);
    expect(fs.readdirSync(tempRoot)).toEqual([]);
  });

  it('refuses other scales, empty or oversized bodies, and formats the upscaler cannot read', async () => {
    const run = fakeRun([]);
    const base = { buffer: Buffer.from('p'), ext: '.png', scale: 4, run, tempRoot };
    await expect(upscalePictureBuffer({ ...base, scale: 3 })).rejects.toMatchObject({ code: 'INVALID_PARAMS' });
    // The model only runs at 4x; asking it for 2x gives a cropped corner of the 4x picture.
    await expect(upscalePictureBuffer({ ...base, scale: 2 })).rejects.toMatchObject({ code: 'INVALID_PARAMS' });
    await expect(upscalePictureBuffer({ ...base, buffer: Buffer.alloc(0) })).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    await expect(upscalePictureBuffer({ ...base, ext: '.gif' })).rejects.toThrow(/PNG, JPEG and WebP/);
    await expect(upscalePictureBuffer({ ...base, ext: null })).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    expect(fs.readdirSync(tempRoot)).toEqual([]);
  });

  it('the old staging upscale is gone: the upload route no longer knows an upscale op', async () => {
    await expect(applyImageEdit({
      stagingId: 'stg_0123456789ab', op: 'upscale', buffer: Buffer.from('x'), ext: '.png', stagingRoot: tempRoot,
    })).rejects.toMatchObject({ code: 'INVALID_OP' });
  });
});

describe('AI upscale: rules the window uses', () => {
  it('offers 2x and 4x and the three paid sizes', () => {
    expect(UPSCALE_SCALES).toEqual([2, 4]);
    expect(PAID_UPSCALE_SIZES).toEqual(['2K', '4K', '8K']);
  });

  it('says why the free upscale cannot run, and nothing when it can', () => {
    const ok = { ok: true };
    expect(freeUpscaleBlockedReason({ width: 100, height: 100, scale: 2, upscaler: null })).toMatch(/Checking/);
    expect(freeUpscaleBlockedReason({ width: 100, height: 100, scale: 2, upscaler: { ok: false } })).toMatch(/not installed/);
    expect(freeUpscaleBlockedReason({ width: 0, height: 100, scale: 2, upscaler: ok })).toMatch(/no picture/);
    expect(freeUpscaleBlockedReason({ width: 4096, height: 100, scale: 4, upscaler: ok })).toBeNull();
    expect(freeUpscaleBlockedReason({ width: 4097, height: 100, scale: 4, upscaler: ok })).toMatch(/16384/);
    expect(freeUpscaleBlockedReason({ width: 4097, height: 100, scale: 2, upscaler: ok })).toMatch(/16384/);
    expect(freeUpscaleBlockedReason({ width: 4096, height: 100, scale: 2, upscaler: ok })).toBeNull();
  });

  it('labels the picture shape and the results in plain words', () => {
    expect(pictureRatioLabel(1024, 512)).toBe('2:1');
    expect(pictureRatioLabel(1500, 1000)).toBe('3:2');
    expect(pictureRatioLabel(1013, 689)).toBe('1.47:1');
    expect(pictureRatioLabel(0, 10)).toBe('');
    expect(upscaleDoneText(2, { width: 10, height: 5 }, { width: 20, height: 10 })).toMatch(/Upscaled 2×: 10×5 → 20×10px/);
    const notice = paidUpscaleNotice({ resolution: '4K', aspectRatio: '2:1' }, ['Check the aspect.']);
    expect(notice).toMatch(/at 4K, 2:1/);
    expect(notice).toMatch(/Check the aspect\./);
    expect(notice).toMatch(/Nothing is spent yet/);
  });
});

describe('AI upscale: OpenArt set-up (paid, never submitted here)', () => {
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

  it('only fills in the controls: the spend still goes through Estimate and Generate', () => {
    const edit = read('../editor/openart/openArtImageEdit.js');
    expect(edit).toMatch(/openArtApplySeed\(/);
    expect(edit).not.toMatch(/openArtGenerate|openArtEstimate|confirmSpend/);
    const hook = read('../editor/imageEdit/useImageUpscale.js');
    expect(hook).not.toMatch(/openArtGenerate|openArtEstimate|confirmSpend|openArtSubmit/);
  });
});

describe('AI upscale: 2x is the 4x result shrunk', () => {
  it('always asks the server for 4x and shrinks it in the browser for 2x', () => {
    const hook = read('../editor/imageEdit/useImageUpscale.js');
    expect(hook).toMatch(/upscalePictureFile\(.*NATIVE_UPSCALE\)/);
    expect(hook).toMatch(/shrinkUpscale\(blob, out, scale\)/);
    expect(read('../editor/imageEdit/imageUpscale.js')).toMatch(/NATIVE_UPSCALE = 4/);
  });
});

describe('AI upscale: where the controls live', () => {
  const stripSource = () => read('../editor/openart/OpenArtImageTools.jsx');

  it('the OpenArt strip no longer has any upscale control', () => {
    const strip = stripSource();
    expect(strip).not.toMatch(/aria-label="Upscale|Re-render|Upscale \(AI|Upscale with OpenArt/);
    expect(strip).not.toMatch(/fetchUpscaleStatus|openArtPrepareRerender|openArtUpscaleImageLocal|UPSCALE_SCALES/);
    expect(read('../editor/openart/OpenArtResults.jsx')).not.toMatch(/rerenderAspects|aspectOptions/);
    // The strip still has its edit tools and the way into the full window.
    expect(strip).toMatch(/aria-label="Crop"/);
    expect(strip).toMatch(/Edit…/);
  });

  it('the Edit Image window has the free upscale and the paid OpenArt upscale, with help for each', () => {
    const section = read('../editor/imageEdit/ImageEditUpscaleSection.jsx');
    expect(section).toMatch(/aria-label="Upscale amount"/);
    expect(section).toMatch(/Upscale \(AI, free\)/);
    expect(section).toMatch(/Upscale with OpenArt \(paid\)/);
    expect(section).toMatch(/aria-label="OpenArt size"/);
    expect(section).toMatch(/aria-label="OpenArt aspect ratio"/);
    expect(read('../editor/imageEdit/ImageEditPanel.jsx')).toMatch(/<ImageEditUpscaleSection/);
    for (const id of [
      'imageEdit.upscaleScale', 'imageEdit.upscale', 'imageEdit.upscalePaidSize',
      'imageEdit.upscalePaidAspect', 'imageEdit.upscalePaid',
    ]) {
      expect(HELP_CONTENT[id]).toBeTruthy();
      expect(section).toContain(`'${id}'`);
    }
    for (const id of ['openart.image.upscaleScale', 'openart.image.upscale', 'openart.image.rerender']) {
      expect(HELP_CONTENT[id]).toBeUndefined();
    }
  });

  it('the free upscale replaces the picture being edited, and Reset goes back to the original', () => {
    const dialog = read('../editor/imageEdit/ImageEditPanel.jsx');
    expect(dialog).toMatch(/upscaled\?\.img \|\| loadedImg/);
    expect(dialog).toMatch(/setUpscaled\(null\)/);
    expect(dialog).toMatch(/isIdentityRecipe\(recipe\) && !upscaled/);
    expect(dialog).toMatch(/URL\.revokeObjectURL/);
  });

  it('the paid upscale sets up OpenArt, opens its workspace and closes the window', () => {
    const edit = read('../editor/openart/openArtImageEdit.js');
    expect(edit).toMatch(/export async function openArtSendPictureForUpscale/);
    expect(edit).toMatch(/selectAiProvider\('openart'\)/);
    expect(read('../editor/imageEdit/ImageEditPanel.jsx')).toMatch(/onSentToOpenArt/);
  });

  it('the API exposes status and upscale-picture on the localhost-only image tools route', () => {
    const plugin = read('../../vite-plugins/imageToolsApi.js');
    expect(plugin).toMatch(/action === 'upscale-status'/);
    expect(plugin).toMatch(/action === 'upscale-picture'/);
    expect(plugin).not.toMatch(/action === 'upscale'\)/);
    expect(plugin).toMatch(/isLocalDevHost\(req\)/);
  });

  it('the runner never uses a shell', () => {
    const runner = read('../dev/image/upscaleRunner.js');
    expect(runner).toMatch(/shell: false/);
    expect(runner).not.toMatch(/exec\(|execSync|shell: true/);
  });
});

describe('Image edit: help and docs stay in step', () => {
  it('the Edit Image encyclopedia entry covers the OpenArt strip and the window upscale', async () => {
    const { ENCYCLOPEDIA_ENTRIES } = await import('../ui/hoverHelp/encyclopedia.js');
    const entry = ENCYCLOPEDIA_ENTRIES.find((e) => e.id === 'edit-image');
    expect(entry).toBeTruthy();
    expect(entry.body).toMatch(/Apply to Result/);
    expect(entry.body).toMatch(/Upscale \(AI, free\)/);
    expect(entry.body).toMatch(/Upscale with OpenArt \(paid\)/);
  });

  it('the roadmap and the acceptance doc describe the image work and its paid boundary', () => {
    const roadmap = read('../../docs/ROADMAP.md');
    expect(roadmap).toMatch(/ACCEPTANCE_IMAGE_EDIT\.md/);
    expect(roadmap).toMatch(/Upscale with OpenArt \(paid\)/);
    const acceptance = read('../../docs/ACCEPTANCE_IMAGE_EDIT.md');
    expect(acceptance).toMatch(/Upscale section/);
    expect(acceptance).toMatch(/never submits by itself/);
  });
});
