/**
 * ffmpeg argument builders and validation for the OpenArt video edit tools.
 *
 * Pure: no Node builtins, so the editor UI can import the limits. Every builder returns an
 * argv array (never a shell string); the runner spawns ffmpeg with `shell: false`.
 */

export const VIDEO_EDIT_OPS = Object.freeze(['trim', 'speed', 'mute', 'replace-audio', 'concat']);

export const VIDEO_SPEED_MIN = 0.25;
export const VIDEO_SPEED_MAX = 4;
export const VIDEO_FADE_MAX_MS = 3000;
/** Shortest clip a trim may leave behind. */
export const VIDEO_MIN_CLIP_SEC = 0.1;

export class VideoEditError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = 'VideoEditError';
    this.code = code;
    this.details = details;
  }
}

const BASE = ['-y', '-hide_banner', '-loglevel', 'error', '-nostdin'];
// Re-encode with H.264 + yuv420p so the result plays in every browser and the standalone player.
const H264 = [
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
];
const AAC = ['-c:a', 'aac', '-b:a', '160k'];

/** Trim a number to at most 3 decimals without trailing zeros (stable argv text). */
function num(value) {
  return String(Number(Number(value).toFixed(3)));
}

function needFinite(value, label) {
  const v = Number(value);
  if (!Number.isFinite(v)) {
    throw new VideoEditError('INVALID_PARAMS', `${label} must be a number`);
  }
  return v;
}

/**
 * Validate a trim request against the clip length. Returns normalized seconds and fade ms.
 * @param {{ startSec?: number, endSec?: number, durationSec?: number|null, fadeInMs?: number, fadeOutMs?: number }} p
 */
export function validateTrim({
  startSec = 0,
  endSec = null,
  durationSec = null,
  fadeInMs = 0,
  fadeOutMs = 0,
} = {}) {
  const duration = durationSec == null ? null : needFinite(durationSec, 'Clip duration');
  const start = needFinite(startSec ?? 0, 'In point');
  const end = endSec == null ? duration : needFinite(endSec, 'Out point');
  if (end == null) {
    throw new VideoEditError('INVALID_REGION', 'Out point is required when the clip length is unknown');
  }
  if (start < 0) throw new VideoEditError('INVALID_REGION', 'In point cannot be negative');
  if (end <= start) throw new VideoEditError('INVALID_REGION', 'Out point must be after the In point');
  if (duration != null && end > duration + 0.05) {
    throw new VideoEditError('INVALID_REGION', 'Out point is past the end of the clip');
  }
  const length = end - start;
  if (length < VIDEO_MIN_CLIP_SEC) {
    throw new VideoEditError('INVALID_REGION', `Trimmed clip must be at least ${VIDEO_MIN_CLIP_SEC}s`);
  }
  const fadeIn = needFinite(fadeInMs ?? 0, 'Fade in');
  const fadeOut = needFinite(fadeOutMs ?? 0, 'Fade out');
  if (fadeIn < 0 || fadeOut < 0 || fadeIn > VIDEO_FADE_MAX_MS || fadeOut > VIDEO_FADE_MAX_MS) {
    throw new VideoEditError('INVALID_PARAMS', `Fades must be 0–${VIDEO_FADE_MAX_MS} ms`);
  }
  if (fadeIn + fadeOut > length * 1000) {
    throw new VideoEditError('INVALID_PARAMS', 'Fade in + fade out is longer than the trimmed clip');
  }
  return { startSec: start, endSec: end, lengthSec: length, fadeInMs: fadeIn, fadeOutMs: fadeOut };
}

/** Validate a speed factor (0.25×–4×). */
export function validateSpeed(factor) {
  const f = needFinite(factor, 'Speed');
  if (f < VIDEO_SPEED_MIN || f > VIDEO_SPEED_MAX) {
    throw new VideoEditError('INVALID_PARAMS', `Speed must be ${VIDEO_SPEED_MIN}×–${VIDEO_SPEED_MAX}×`);
  }
  return f;
}

/** `atempo` only accepts 0.5–2 per instance, so chain instances for wider factors. */
export function atempoChain(factor) {
  const parts = [];
  let rest = factor;
  while (rest > 2) {
    parts.push(2);
    rest /= 2;
  }
  while (rest < 0.5) {
    parts.push(0.5);
    rest /= 0.5;
  }
  parts.push(rest);
  return parts.map((p) => `atempo=${Number(p.toFixed(6))}`).join(',');
}

/** Cut to [start, end] with optional fades. Input-side seek keeps filter time 0-based. */
export function buildTrimArgv({
  input, output, startSec, endSec, fadeInMs = 0, fadeOutMs = 0, hasAudio = true,
}) {
  const length = endSec - startSec;
  const vf = [];
  const af = [];
  if (fadeInMs > 0) {
    const d = num(fadeInMs / 1000);
    vf.push(`fade=t=in:st=0:d=${d}`);
    af.push(`afade=t=in:st=0:d=${d}`);
  }
  if (fadeOutMs > 0) {
    const d = num(fadeOutMs / 1000);
    const st = num(length - fadeOutMs / 1000);
    vf.push(`fade=t=out:st=${st}:d=${d}`);
    af.push(`afade=t=out:st=${st}:d=${d}`);
  }
  const argv = [...BASE, '-ss', num(startSec), '-t', num(length), '-i', input];
  if (vf.length) argv.push('-vf', vf.join(','));
  argv.push(...H264);
  if (hasAudio) {
    if (af.length) argv.push('-af', af.join(','));
    argv.push(...AAC);
  } else {
    argv.push('-an');
  }
  argv.push(output);
  return argv;
}

/**
 * Change playback speed; audio keeps its pitch via chained `atempo`. Pass `fps` to hold the clip's
 * frame rate (otherwise slow motion halves it and looks choppy).
 */
export function buildSpeedArgv({ input, output, factor, hasAudio = true, fps = null }) {
  const rate = Number(fps) > 0 ? `,fps=${num(Math.min(120, Number(fps)))}` : '';
  const argv = [...BASE, '-i', input, '-vf', `setpts=PTS/${num(factor)}${rate}`, ...H264];
  if (hasAudio) argv.push('-af', atempoChain(factor), ...AAC);
  else argv.push('-an');
  argv.push(output);
  return argv;
}

/** Drop the audio track; video is copied untouched. */
export function buildMuteArgv({ input, output }) {
  return [...BASE, '-i', input, '-c:v', 'copy', '-an', '-movflags', '+faststart', output];
}

/**
 * Replace the audio with another file. `apad` + `-shortest` keeps the video's length: shorter audio
 * is padded with silence, longer audio is cut at the end of the video.
 */
export function buildReplaceAudioArgv({ input, audioInput, output }) {
  return [
    ...BASE, '-i', input, '-i', audioInput,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', ...AAC, '-af', 'apad', '-shortest',
    '-movflags', '+faststart', output,
  ];
}

/** Write one still frame as an image. `last` seeks near the end and keeps the final frame. */
export function buildExtractFrameArgv({ input, output, atSec = 0, last = false }) {
  if (last) {
    return [...BASE, '-sseof', '-0.5', '-i', input, '-update', '1', output];
  }
  return [...BASE, '-ss', num(Math.max(0, atSec)), '-i', input, '-frames:v', '1', output];
}

/**
 * Join clips in the given order. Every clip is scaled/padded to `width`×`height` at `fps` so
 * mismatched clips still join. Audio is kept only when every clip has an audio track.
 * @param {{ inputs: Array<{ path: string, hasAudio: boolean }>, output: string, width: number, height: number, fps: number }} p
 */
export function buildConcatArgv({ inputs, output, width, height, fps }) {
  if (!Array.isArray(inputs) || inputs.length < 2) {
    throw new VideoEditError('INVALID_PARAMS', 'Joining needs at least two clips');
  }
  const w = Math.max(2, Math.floor(width / 2) * 2);
  const h = Math.max(2, Math.floor(height / 2) * 2);
  const rate = Math.min(120, Math.max(1, Number(fps) || 30));
  const withAudio = inputs.every((i) => i.hasAudio);
  const chains = [];
  let labels = '';
  inputs.forEach((_, i) => {
    chains.push(
      `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,`
      + `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${num(rate)},format=yuv420p[v${i}]`,
    );
    labels += `[v${i}]`;
    if (withAudio) {
      chains.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
      labels += `[a${i}]`;
    }
  });
  const join = `${labels}concat=n=${inputs.length}:v=1:a=${withAudio ? 1 : 0}[v]${withAudio ? '[a]' : ''}`;
  const argv = [...BASE];
  for (const clip of inputs) argv.push('-i', clip.path);
  argv.push('-filter_complex', [...chains, join].join(';'), '-map', '[v]');
  if (withAudio) argv.push('-map', '[a]', ...AAC);
  else argv.push('-an');
  argv.push(...H264, output);
  return argv;
}

function parseRate(text) {
  const [a, b] = String(text || '').split('/');
  const n = Number(a);
  const d = b == null ? 1 : Number(b);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0 || n === 0) return null;
  return Number((n / d).toFixed(3));
}

/**
 * Reduce `ffprobe -print_format json -show_format -show_streams` output to what the tools need.
 * @returns {{ durationSec: number|null, width: number|null, height: number|null, fps: number|null,
 *   hasAudio: boolean, videoCodec: string|null, audioCodec: string|null, bytes: number|null }}
 */
export function parseProbe(json, { requireVideo = true } = {}) {
  const streams = Array.isArray(json?.streams) ? json.streams : [];
  const video = streams.find((s) => s?.codec_type === 'video') || null;
  const audio = streams.find((s) => s?.codec_type === 'audio') || null;
  if (!video && requireVideo) {
    throw new VideoEditError('INVALID_VIDEO', 'File has no video stream');
  }
  const duration = Number(json?.format?.duration ?? video?.duration ?? audio?.duration);
  const bytes = Number(json?.format?.size);
  return {
    durationSec: Number.isFinite(duration) && duration > 0 ? duration : null,
    width: Number(video?.width) || null,
    height: Number(video?.height) || null,
    fps: video ? (parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate)) : null,
    hasAudio: Boolean(audio),
    videoCodec: video?.codec_name || null,
    audioCodec: audio?.codec_name || null,
    bytes: Number.isFinite(bytes) ? bytes : null,
  };
}
