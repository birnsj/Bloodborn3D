/**
 * Pure ffmpeg argv/filtergraph builder that renders a Video Editor sequence to an mp4.
 * No process or file access here: the render job in videoToolsApi.js supplies resolved file paths
 * and runs the argv. The export, not the monitor, is the source of truth for how a cut looks.
 *
 * How the sequence maps to ffmpeg:
 *  - Every clip is its own `-i`, trimmed, retimed, faded, then overlaid (video, bottom track first)
 *    on a black base, or delayed and mixed (audio).
 *  - A Cross Dissolve is centred on the cut: the incoming clip is pulled earlier by its "before"
 *    half and fades its alpha in over the whole transition while the outgoing clip keeps playing
 *    underneath for the "after" half. Dip to Black fades alpha out/in over the black base.
 */
import {
  adjacentAfter,
  adjacentBefore,
  clipEnd,
  sequenceDuration,
  trackIsActive,
  transitionHalves,
} from '../../core/videoSequence.js';
import { VideoEditError, atempoChain } from '../../providers/video/ffmpegArgs.js';

const AUDIO_RATE = 48000;

const ntsc = { 23.976: '24000/1001', 29.97: '30000/1001', 59.94: '60000/1001' };

/** Frame rate as ffmpeg text, exact for the NTSC family. */
export function fpsText(fps) {
  const key = Number(Number(fps).toFixed(3));
  if (ntsc[key]) return ntsc[key];
  return String(Number(Number(fps).toFixed(6)));
}

const sec = (frames, fps) => Number((frames / fps).toFixed(6));
const evenDown = (n) => Math.max(2, Math.floor(n / 2) * 2);

/**
 * Where a clip actually plays in the render, with its dissolve handles, and the fades on it.
 * `startF`/`endF` are timeline frames; `srcIn`/`srcOut` are source frames.
 */
export function renderSpan(track, clip) {
  const own = track.kind === 'video' && adjacentBefore(track, clip) ? clip.transitionIn : null;
  const nextClip = adjacentAfter(track, clip);
  const next = track.kind === 'video' ? nextClip?.transitionIn : null;
  const head = own?.type === 'crossDissolve' ? transitionHalves(own.frames).before : 0;
  const tail = next?.type === 'crossDissolve' ? transitionHalves(next.frames).after : 0;
  const end = clipEnd(clip);
  const startF = clip.startFrame - head;
  const endF = end + tail;

  // Fades are multiplied together, like the monitor does: chained fades give the same product.
  const ramps = [];
  if (clip.fadeInFrames > 0) ramps.push({ dir: 'in', st: clip.startFrame - startF, d: clip.fadeInFrames });
  // A fade-out would also dim the extra tail the next clip dissolves over, so it is skipped then.
  if (clip.fadeOutFrames > 0 && tail === 0) ramps.push({ dir: 'out', st: end - clip.fadeOutFrames - startF, d: clip.fadeOutFrames });
  if (own?.type === 'crossDissolve') ramps.push({ dir: 'in', st: 0, d: own.frames });
  if (own?.type === 'dipToBlack') {
    const after = transitionHalves(own.frames).after;
    if (after > 0) ramps.push({ dir: 'in', st: 0, d: after });
  }
  if (next?.type === 'dipToBlack') {
    const before = transitionHalves(next.frames).before;
    if (before > 0) ramps.push({ dir: 'out', st: end - before - startF, d: before });
  }
  return {
    startF,
    endF,
    srcIn: Math.max(0, clip.inFrame - head * clip.speed),
    srcOut: clip.outFrame + tail * clip.speed,
    ramps: ramps.map((r) => ({ ...r, st: Math.max(0, r.st) })),
  };
}

function videoRampFilters(ramps, fps) {
  return ramps.map((r) => `fade=t=${r.dir}:st=${sec(r.st, fps)}:d=${sec(r.d, fps)}:alpha=1`);
}

function audioRampFilters(ramps, fps) {
  return ramps.map((r) => `afade=t=${r.dir}:st=${sec(r.st, fps)}:d=${sec(r.d, fps)}`);
}

/**
 * @param {object} seq a normalized sequence
 * @param {{ assets: Record<string, { path: string }>, outputPath: string, crf?: number }} opts
 * @returns {{ argv: string[], durationSec: number, width: number, height: number, fps: number,
 *   videoClips: number, audioClips: number }}
 */
export function buildTimelineRenderArgv(seq, { assets, outputPath, crf = 18 }) {
  const totalFrames = sequenceDuration(seq);
  if (totalFrames < 1) throw new VideoEditError('INVALID_PARAMS', 'The sequence is empty: add a clip first');
  if (!outputPath || typeof outputPath !== 'string') throw new VideoEditError('INVALID_PARAMS', 'Missing output path');
  const fps = seq.fps;
  const width = evenDown(seq.width);
  const height = evenDown(seq.height);
  const total = sec(totalFrames, fps);

  const inputs = [];
  const addInput = (clip) => {
    const asset = assets?.[clip.assetId];
    if (!asset?.path) throw new VideoEditError('INVALID_ASSET', `A clip's source file is missing (${clip.name || clip.assetId})`);
    inputs.push(asset.path);
    return inputs.length - 1;
  };

  const graph = [];
  graph.push(`color=c=black:s=${width}x${height}:r=${fpsText(fps)}:d=${total},format=yuv420p[base]`);
  let acc = 'base';
  let videoClips = 0;
  const audioLabels = [];

  seq.tracks.forEach((track) => {
    if (!trackIsActive(seq, track)) return;
    for (const clip of track.clips) {
      const span = renderSpan(track, clip);
      const speed = clip.speed;
      const startSec = sec(span.startF, fps);
      const endSec = sec(span.endF, fps);

      if (track.kind === 'video') {
        const idx = addInput(clip);
        const n = videoClips;
        const chain = [
          `trim=start=${sec(span.srcIn, fps)}:end=${sec(span.srcOut, fps)}`,
          `setpts=(PTS-STARTPTS)/${Number(speed.toFixed(6))}`,
          `fps=${fpsText(fps)}`,
          `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
          `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
          'setsar=1',
          'format=rgba',
        ];
        if (clip.opacity < 1) chain.push(`colorchannelmixer=aa=${Number(clip.opacity.toFixed(4))}`);
        chain.push(...videoRampFilters(span.ramps, fps));
        chain.push(`setpts=PTS+${startSec}/TB`);
        graph.push(`[${idx}:v]${chain.join(',')}[v${n}]`);
        graph.push(`[${acc}][v${n}]overlay=eof_action=pass:enable='between(t,${startSec},${endSec})'[o${n}]`);
        acc = `o${n}`;
        videoClips += 1;
      }

      // The render job probes each file, so a clip without an audio stream is silent even when the
      // saved clip assumed it had sound (browser-metadata fallback).
      if (clip.hasAudio === false || assets[clip.assetId].hasAudio === false) continue;
      // A video clip's own sound reuses the clip's input; an audio-track clip needs its own.
      const idx = track.kind === 'video' ? inputs.length - 1 : addInput(clip);
      const label = `a${audioLabels.length}`;
      const delayMs = Math.round(startSec * 1000);
      const chain = [
        `atrim=start=${sec(span.srcIn, fps)}:end=${sec(span.srcOut, fps)}`,
        'asetpts=PTS-STARTPTS',
        atempoChain(speed),
        `aformat=sample_rates=${AUDIO_RATE}:channel_layouts=stereo`,
      ];
      if (clip.volume !== 1) chain.push(`volume=${Number(clip.volume.toFixed(4))}`);
      chain.push(...audioRampFilters(span.ramps, fps));
      if (delayMs > 0) chain.push(`adelay=${delayMs}:all=1`);
      graph.push(`[${idx}:a]${chain.join(',')}[${label}]`);
      audioLabels.push(label);
    }
  });

  graph.push(`[${acc}]format=yuv420p[vout]`);
  if (audioLabels.length) {
    const ins = audioLabels.map((l) => `[${l}]`).join('');
    graph.push(`${ins}amix=inputs=${audioLabels.length}:duration=longest:normalize=0,apad=whole_dur=${total}[aout]`);
  }

  const argv = ['-y', '-hide_banner', '-loglevel', 'error', '-nostdin', '-progress', 'pipe:1', '-nostats'];
  for (const file of inputs) argv.push('-i', file);
  argv.push('-filter_complex', graph.join(';'), '-map', '[vout]');
  if (audioLabels.length) argv.push('-map', '[aout]');
  argv.push(
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-pix_fmt', 'yuv420p',
    '-r', fpsText(fps),
  );
  if (audioLabels.length) argv.push('-c:a', 'aac', '-b:a', '192k', '-ar', String(AUDIO_RATE));
  argv.push('-t', String(total), '-movflags', '+faststart', outputPath);

  return {
    argv,
    durationSec: total,
    width,
    height,
    fps,
    videoClips,
    audioClips: audioLabels.length,
  };
}
