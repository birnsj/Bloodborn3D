import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  VIDEO_FADE_MAX_MS,
  VideoEditError,
  atempoChain,
  buildConcatArgv,
  buildExtractFrameArgv,
  buildMuteArgv,
  buildReplaceAudioArgv,
  buildSpeedArgv,
  buildTrimArgv,
  parseProbe,
  validateSpeed,
  validateTrim,
} from '../providers/video/ffmpegArgs.js';
import {
  applyVideoEdit,
  extractVideoFrame,
  getVideoToolsStatus,
  probeStagingVideo,
  revertVideoEdits,
} from '../dev/video/videoEditSession.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import { parseByteRange, sendBufferWithRange } from '../../vite-plugins/fsSafety.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(HERE, rel), 'utf8');

describe('video edit: ffmpeg argument builders', () => {
  it('trim seeks on the input side and writes fades for picture and sound', () => {
    const argv = buildTrimArgv({
      input: 'in.mp4', output: 'out.mp4', startSec: 1, endSec: 3.5, fadeInMs: 500, fadeOutMs: 250,
    });
    expect(argv.indexOf('-ss')).toBeLessThan(argv.indexOf('-i'));
    expect(argv[argv.indexOf('-t') + 1]).toBe('2.5');
    expect(argv[argv.indexOf('-vf') + 1]).toBe('fade=t=in:st=0:d=0.5,fade=t=out:st=2.25:d=0.25');
    expect(argv[argv.indexOf('-af') + 1]).toBe('afade=t=in:st=0:d=0.5,afade=t=out:st=2.25:d=0.25');
    expect(argv.at(-1)).toBe('out.mp4');
  });

  it('trim of a silent clip drops audio flags instead of failing on -af', () => {
    const argv = buildTrimArgv({
      input: 'in.mp4', output: 'out.mp4', startSec: 0, endSec: 2, fadeInMs: 200, hasAudio: false,
    });
    expect(argv).toContain('-an');
    expect(argv).not.toContain('-af');
    expect(argv).not.toContain('-c:a');
  });

  it('validateTrim rejects bad regions and over-long fades', () => {
    expect(() => validateTrim({ startSec: 2, endSec: 1, durationSec: 5 })).toThrow(/after the In/);
    expect(() => validateTrim({ startSec: -1, endSec: 1, durationSec: 5 })).toThrow(/negative/);
    expect(() => validateTrim({ startSec: 0, endSec: 9, durationSec: 5 })).toThrow(/past the end/);
    expect(() => validateTrim({ startSec: 0, endSec: 0.05, durationSec: 5 })).toThrow(/at least/);
    expect(() => validateTrim({ startSec: 0, endSec: 1, durationSec: 5, fadeInMs: 700, fadeOutMs: 700 }))
      .toThrow(/longer than the trimmed clip/);
    expect(() => validateTrim({ startSec: 0, endSec: 5, durationSec: 5, fadeInMs: VIDEO_FADE_MAX_MS + 1 }))
      .toThrow(/Fades must be/);
    const ok = validateTrim({ durationSec: 4, fadeOutMs: 1000 });
    expect(ok).toMatchObject({ startSec: 0, endSec: 4, lengthSec: 4, fadeOutMs: 1000 });
  });

  it('speed keeps pitch with chained atempo and stays inside 0.25x-4x', () => {
    expect(atempoChain(1.5)).toBe('atempo=1.5');
    expect(atempoChain(4)).toBe('atempo=2,atempo=2');
    expect(atempoChain(0.25)).toBe('atempo=0.5,atempo=0.5');
    expect(atempoChain(3)).toBe('atempo=2,atempo=1.5');
    expect(validateSpeed('2')).toBe(2);
    expect(() => validateSpeed(0.1)).toThrow(/Speed must be/);
    expect(() => validateSpeed(5)).toThrow(/Speed must be/);
    expect(() => validateSpeed('fast')).toThrow(/number/);
    const argv = buildSpeedArgv({ input: 'a.mp4', output: 'b.mp4', factor: 2 });
    expect(argv[argv.indexOf('-vf') + 1]).toBe('setpts=PTS/2');
    expect(argv[argv.indexOf('-af') + 1]).toBe('atempo=2');
    const held = buildSpeedArgv({ input: 'a.mp4', output: 'b.mp4', factor: 0.5, fps: 24 });
    expect(held[held.indexOf('-vf') + 1]).toBe('setpts=PTS/0.5,fps=24');
  });

  it('mute copies the picture and drops audio', () => {
    const argv = buildMuteArgv({ input: 'a.mp4', output: 'b.mp4' });
    expect(argv).toEqual(expect.arrayContaining(['-c:v', 'copy', '-an']));
  });

  it('replace audio keeps the video length (pad + shortest) and maps both inputs', () => {
    const argv = buildReplaceAudioArgv({ input: 'v.mp4', audioInput: 's.mp3', output: 'o.mp4' });
    expect(argv).toEqual(expect.arrayContaining(['-map', '0:v:0', '-map', '1:a:0', '-shortest']));
    expect(argv[argv.indexOf('-af') + 1]).toBe('apad');
  });

  it('frame extraction supports a time and the true last frame', () => {
    const at = buildExtractFrameArgv({ input: 'v.mp4', output: 'f.png', atSec: 1.25 });
    expect(at.slice(at.indexOf('-ss'), at.indexOf('-ss') + 2)).toEqual(['-ss', '1.25']);
    expect(at).toEqual(expect.arrayContaining(['-frames:v', '1']));
    const last = buildExtractFrameArgv({ input: 'v.mp4', output: 'f.png', last: true });
    expect(last).toEqual(expect.arrayContaining(['-sseof', '-0.5', '-update', '1']));
  });

  it('join normalizes every clip and only keeps audio when all clips have it', () => {
    const withAudio = buildConcatArgv({
      inputs: [{ path: 'a.mp4', hasAudio: true }, { path: 'b.mp4', hasAudio: true }],
      output: 'o.mp4', width: 1281, height: 721, fps: 24,
    });
    const graph = withAudio[withAudio.indexOf('-filter_complex') + 1];
    expect(graph).toContain('scale=1280:720');
    expect(graph).toContain('concat=n=2:v=1:a=1[v][a]');
    expect(withAudio).toEqual(expect.arrayContaining(['-map', '[a]']));

    const silent = buildConcatArgv({
      inputs: [{ path: 'a.mp4', hasAudio: true }, { path: 'b.mp4', hasAudio: false }],
      output: 'o.mp4', width: 640, height: 360, fps: 30,
    });
    expect(silent[silent.indexOf('-filter_complex') + 1]).toContain('concat=n=2:v=1:a=0[v]');
    expect(silent).toContain('-an');
    expect(() => buildConcatArgv({ inputs: [{ path: 'a.mp4', hasAudio: true }], output: 'o.mp4', width: 2, height: 2, fps: 1 }))
      .toThrow(VideoEditError);
  });

  it('parseProbe reads length, size, frame rate and the audio track', () => {
    const info = parseProbe({
      format: { duration: '4.04', size: '1000' },
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, avg_frame_rate: '24000/1001' },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
    });
    expect(info).toMatchObject({
      durationSec: 4.04, width: 1280, height: 720, fps: 23.976, hasAudio: true, bytes: 1000,
    });
    expect(() => parseProbe({ streams: [{ codec_type: 'audio' }] })).toThrow(/no video stream/);
    expect(parseProbe({ streams: [{ codec_type: 'audio' }] }, { requireVideo: false }).hasAudio).toBe(true);
  });
});

describe('video edit: staging session (fake ffmpeg)', () => {
  let root;
  const ID = 'stg_0123456789ab';
  const probeFor = (hasAudio = true) => async () => ({
    durationSec: 4, width: 1280, height: 720, fps: 24, hasAudio,
  });
  /** Stand-in for ffmpeg: record argv and create the output file named by the last argument. */
  const fakeRun = (calls) => async (argv) => {
    calls.push(argv);
    fs.writeFileSync(argv.at(-1), 'edited');
  };
  const writeStaging = (extra = {}) => {
    fs.writeFileSync(path.join(root, `${ID}.mp4`), 'original-bytes');
    fs.writeFileSync(path.join(root, `${ID}.json`), JSON.stringify({
      stagingId: ID, media: 'video', fileName: `${ID}.mp4`, relativePath: `${ID}.mp4`, ...extra,
    }));
  };
  const meta = () => JSON.parse(fs.readFileSync(path.join(root, `${ID}.json`), 'utf8'));

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-video-edit-'));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('a trim writes a new file, keeps the original and records the edit', async () => {
    writeStaging();
    const calls = [];
    const res = await applyVideoEdit({
      stagingId: ID, op: 'trim', params: { startSec: 1, endSec: 3 }, stagingRoot: root,
      run: fakeRun(calls), probe: probeFor(),
    });
    expect(res.staging.fileName).toBe(`${ID}.e1.mp4`);
    expect(res.staging.originalFileName).toBe(`${ID}.mp4`);
    expect(fs.existsSync(path.join(root, `${ID}.mp4`))).toBe(true);
    expect(meta().edits).toHaveLength(1);
    expect(meta().edits[0]).toMatchObject({ op: 'trim', params: { startSec: 1, endSec: 3 } });
    expect(calls[0]).toContain(path.join(root, `${ID}.mp4`));
  });

  it('a second edit chains from the current file and removes the previous edited copy', async () => {
    writeStaging();
    const calls = [];
    const opts = { stagingId: ID, stagingRoot: root, run: fakeRun(calls), probe: probeFor() };
    await applyVideoEdit({ ...opts, op: 'speed', params: { factor: 2 } });
    await applyVideoEdit({ ...opts, op: 'mute' });
    expect(calls[1]).toContain(path.join(root, `${ID}.e1.mp4`));
    expect(meta().fileName).toBe(`${ID}.e2.mp4`);
    expect(fs.existsSync(path.join(root, `${ID}.e1.mp4`))).toBe(false);
    expect(fs.existsSync(path.join(root, `${ID}.mp4`))).toBe(true);
    expect(meta().edits.map((e) => e.op)).toEqual(['speed', 'mute']);
  });

  it('revert restores the original and deletes the edited copy', async () => {
    writeStaging();
    const opts = { stagingId: ID, stagingRoot: root, run: fakeRun([]), probe: probeFor() };
    await applyVideoEdit({ ...opts, op: 'speed', params: { factor: 2 } });
    const res = await revertVideoEdits({ stagingId: ID, stagingRoot: root, probe: probeFor() });
    expect(res.staging.fileName).toBe(`${ID}.mp4`);
    expect(meta().edits).toEqual([]);
    expect(meta().originalFileName).toBeUndefined();
    expect(fs.existsSync(path.join(root, `${ID}.e1.mp4`))).toBe(false);
    const probed = await probeStagingVideo({ stagingId: ID, stagingRoot: root, probe: probeFor() });
    expect(probed).toMatchObject({ edited: false, editCount: 0 });
  });

  it('a failed ffmpeg run leaves the staging clip untouched', async () => {
    writeStaging();
    const failing = async (argv) => {
      fs.writeFileSync(argv.at(-1), 'partial');
      throw new VideoEditError('FFMPEG_FAILED', 'boom');
    };
    await expect(applyVideoEdit({
      stagingId: ID, op: 'speed', params: { factor: 2 }, stagingRoot: root, run: failing, probe: probeFor(),
    })).rejects.toThrow(/boom/);
    expect(meta().fileName).toBe(`${ID}.mp4`);
    expect(fs.existsSync(path.join(root, `${ID}.e1.mp4`))).toBe(false);
  });

  it('rejects bad input before running ffmpeg', async () => {
    writeStaging();
    const calls = [];
    const base = { stagingId: ID, stagingRoot: root, run: fakeRun(calls), probe: probeFor() };
    await expect(applyVideoEdit({ ...base, op: 'explode' })).rejects.toThrow(/Unknown video edit/);
    await expect(applyVideoEdit({ ...base, op: 'trim', params: { startSec: 3, endSec: 1 } }))
      .rejects.toThrow(/after the In/);
    await expect(applyVideoEdit({ ...base, op: 'speed', params: { factor: 9 } })).rejects.toThrow(/Speed must be/);
    await expect(applyVideoEdit({ ...base, op: 'replace-audio', params: {} })).rejects.toThrow(/audio asset/);
    await expect(applyVideoEdit({ ...base, op: 'concat', params: {} })).rejects.toThrow(/clip to join/);
    await expect(applyVideoEdit({ ...base, op: 'mute', probe: probeFor(false) })).rejects.toThrow(/no audio/);
    await expect(applyVideoEdit({ ...base, stagingId: '../escape', op: 'mute' })).rejects.toThrow(/Invalid stagingId/);
    expect(calls).toHaveLength(0);
  });

  it('refuses image staging results', async () => {
    fs.writeFileSync(path.join(root, `${ID}.png`), 'png');
    fs.writeFileSync(path.join(root, `${ID}.json`), JSON.stringify({
      stagingId: ID, media: 'image', fileName: `${ID}.png`,
    }));
    await expect(applyVideoEdit({
      stagingId: ID, op: 'mute', stagingRoot: root, run: fakeRun([]), probe: probeFor(),
    })).rejects.toThrow(/image, not a video/);
  });

  it('join orders the clips and replace-audio probes the sound file', async () => {
    writeStaging();
    const calls = [];
    const probes = [];
    const probe = async (file, opts) => {
      probes.push([path.basename(file), opts?.requireVideo]);
      return { durationSec: 4, width: 640, height: 360, fps: 30, hasAudio: true };
    };
    const base = { stagingId: ID, stagingRoot: root, run: fakeRun(calls), probe };
    await applyVideoEdit({ ...base, op: 'concat', params: { position: 'before' }, assetPath: path.join(root, 'other.mp4') });
    const inputs = calls[0].filter((a, i) => calls[0][i - 1] === '-i');
    expect(path.basename(inputs[0])).toBe('other.mp4');
    expect(path.basename(inputs[1])).toBe(`${ID}.mp4`);
    await applyVideoEdit({ ...base, op: 'replace-audio', assetPath: path.join(root, 'song.mp3') });
    expect(probes).toContainEqual(['song.mp3', false]);
  });

  it('extracting a frame writes a ref_ image shaped like a reference upload', async () => {
    writeStaging();
    const calls = [];
    const frame = await extractVideoFrame({
      stagingId: ID, atSec: 1.5, stagingRoot: root, run: fakeRun(calls), probe: probeFor(),
    });
    expect(frame.stagingId).toMatch(/^ref_[a-z0-9]+$/);
    expect(frame.fileName).toBe(`${frame.stagingId}.png`);
    expect(fs.existsSync(frame.absolutePath)).toBe(true);
    expect(frame.bytes).toBeGreaterThan(0);
    await expect(extractVideoFrame({
      stagingId: ID, atSec: 99, stagingRoot: root, run: fakeRun(calls), probe: probeFor(),
    })).rejects.toThrow(/past the end/);
  });

  it('status reports a missing ffmpeg without throwing', async () => {
    const status = await getVideoToolsStatus({
      detect: async () => ({ ok: false, code: 'FFMPEG_MISSING', error: 'not installed' }),
    });
    expect(status).toMatchObject({ ok: false, code: 'FFMPEG_MISSING', error: 'not installed' });
    const found = await getVideoToolsStatus({
      detect: async () => ({ ok: true, ffmpeg: 'C:/ffmpeg.exe', version: 'ffmpeg version 7' }),
    });
    expect(found).toMatchObject({ ok: true, version: 'ffmpeg version 7' });
  });
});

describe('video edit: staging preview supports byte ranges (needed to seek / mark In-Out)', () => {
  const fakeRes = () => {
    const res = { headers: {}, statusCode: 0, body: null };
    res.setHeader = (k, v) => { res.headers[k] = v; };
    res.end = (b) => { res.body = b ?? null; };
    return res;
  };
  const buf = Buffer.from('0123456789');

  it('parses start-end, open-ended and suffix ranges, and rejects bad ones', () => {
    expect(parseByteRange('bytes=2-5', 10)).toEqual({ start: 2, end: 5 });
    expect(parseByteRange('bytes=4-', 10)).toEqual({ start: 4, end: 9 });
    expect(parseByteRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseByteRange('bytes=5-99', 10)).toEqual({ start: 5, end: 9 });
    expect(parseByteRange('bytes=20-30', 10)).toBe('invalid');
    expect(parseByteRange('bytes=6-2', 10)).toBe('invalid');
    expect(parseByteRange('bytes=-', 10)).toBe('invalid');
    expect(parseByteRange(undefined, 10)).toBeNull();
    expect(parseByteRange('items=0-1', 10)).toBeNull();
  });

  it('answers 206 with the slice, 200 for a plain request and 416 for an impossible range', () => {
    const partial = fakeRes();
    sendBufferWithRange({ headers: { range: 'bytes=2-5' } }, partial, buf, 'video/mp4');
    expect(partial.statusCode).toBe(206);
    expect(partial.headers['Content-Range']).toBe('bytes 2-5/10');
    expect(partial.headers['Content-Length']).toBe('4');
    expect(partial.body.toString()).toBe('2345');

    const whole = fakeRes();
    sendBufferWithRange({ headers: {} }, whole, buf, 'video/mp4');
    expect(whole.statusCode).toBe(200);
    expect(whole.headers['Accept-Ranges']).toBe('bytes');
    expect(whole.body.length).toBe(10);

    const bad = fakeRes();
    sendBufferWithRange({ headers: { range: 'bytes=50-60' } }, bad, buf, 'video/mp4');
    expect(bad.statusCode).toBe(416);
    expect(bad.headers['Content-Range']).toBe('bytes */10');
  });

  it('the OpenArt staging-file route uses it', () => {
    expect(read('../../vite-plugins/openArtApi.js')).toMatch(/sendBufferWithRange\(req, res, buf/);
  });
});

describe('video edit: wiring', () => {
  const plugin = read('../../vite-plugins/videoToolsApi.js');
  const component = read('../editor/openart/OpenArtVideoTools.jsx');

  it('the dev API is localhost-only, serve-only and registered', () => {
    expect(plugin).toMatch(/isLocalDevHost\(req\)/);
    expect(plugin).toMatch(/apply:\s*'serve'/);
    expect(read('../../vite.config.js')).toMatch(/videoToolsApiPlugin\(\)/);
  });

  it('malformed JSON bodies are a 400, not a server error', () => {
    expect(plugin).toMatch(/err instanceof SyntaxError \? 'INVALID_PARAMS'/);
  });

  it('ffmpeg is spawned without a shell and the editor never imports Node modules', () => {
    expect(read('../dev/video/ffmpegRunner.js')).toMatch(/shell:\s*false/);
    expect(read('../providers/video/ffmpegArgs.js')).not.toMatch(/from 'node:/);
  });

  it('video results show the tools in place of the thumbnail row, with a playhead ref', () => {
    const results = read('../editor/openart/OpenArtResults.jsx');
    expect(results).toMatch(/<OpenArtVideoTools/);
    expect(results).toMatch(/ref=\{videoRef\}/);
  });

  it('the video view follows the Mode, not whether a result exists', () => {
    const results = read('../editor/openart/OpenArtResults.jsx');
    expect(results).toMatch(/isVideoResult = ui\.mode \? isOpenArtVideoMode\(ui\.mode\)/);
    // A staged result of the other kind is not shown in this view.
    expect(results).toMatch(/stagedIsVideo === isVideoResult/);
    // Tools are mounted for the task even with no result yet (controls stay disabled).
    expect(results).toMatch(/\{isVideoResult \? \(\s*<OpenArtVideoTools/);
  });

  it('every control help key exists, and the tool block itself has no hover help', () => {
    const keys = [...component.matchAll(/helpProps\('([^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) expect(getHelpEntry(key), key).toBeTruthy();
    expect(component).not.toMatch(/<div className="bb-openart-video-tools"[^>]*helpProps/);
  });

  it('offers every approved edit', () => {
    for (const label of ['Apply Trim', 'Apply Speed', 'Remove Audio', 'Replace Audio', 'Join', 'Last Frame']) {
      expect(component).toContain(label);
    }
  });
});
