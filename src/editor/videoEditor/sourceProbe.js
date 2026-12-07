import { createClip } from '../../core/videoSequence.js';
import { probeProjectAsset } from '../../io/videoToolsClient.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';

/**
 * What the editor needs to know about a source file: how long it is, and (when ffprobe is
 * available) its size, frame rate and whether it has sound. Without ffmpeg the browser's own
 * metadata gives length and size; sound is then assumed present for video.
 */

const metaCache = new Map();

/** Read duration and size with a detached media element. */
export function browserMediaMetadata(url, media) {
  return new Promise((resolve, reject) => {
    const el = document.createElement(media === 'audio' ? 'audio' : 'video');
    const done = (fn, value) => {
      el.removeAttribute('src');
      el.load();
      fn(value);
    };
    el.preload = 'metadata';
    el.onloadedmetadata = () => done(resolve, {
      durationSec: el.duration,
      width: el.videoWidth || null,
      height: el.videoHeight || null,
    });
    el.onerror = () => done(reject, new Error('The browser could not read this file'));
    el.src = url;
  });
}

/**
 * @returns {Promise<{ assetId: string, media: 'video'|'audio', durationSec: number, width: number|null,
 *   height: number|null, fps: number|null, hasAudio: boolean, exact: boolean }>}
 */
export function probeSource(entry) {
  const media = entry.kind === 'audio' ? 'audio' : 'video';
  const key = `${entry.id}:${entry.updatedAt || 0}`;
  if (!metaCache.has(key)) {
    const job = (async () => {
      try {
        const { probe } = await probeProjectAsset(entry.id, media);
        return {
          assetId: entry.id,
          media,
          durationSec: probe.durationSec,
          width: probe.width || null,
          height: probe.height || null,
          fps: probe.fps || null,
          hasAudio: media === 'audio' ? true : Boolean(probe.hasAudio),
          exact: true,
        };
      } catch {
        const meta = await browserMediaMetadata(publicAssetUrl(entry.path), media);
        return {
          assetId: entry.id, media, ...meta, fps: null, hasAudio: true, exact: false,
        };
      }
    })();
    metaCache.set(key, job);
    job.catch(() => metaCache.delete(key));
  }
  return metaCache.get(key);
}

/** Build a clip that uses the whole source, in sequence frames. Pure, so it can be tested. */
export function buildClipFromSource(entry, info, { startFrame = 0, fps }) {
  const seconds = Number(info?.durationSec);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('The source has no length');
  const frames = Math.max(1, Math.floor(seconds * fps));
  return createClip({
    assetId: entry.id,
    media: info.media,
    name: entry.name || '',
    startFrame,
    inFrame: 0,
    outFrame: frames,
    sourceFrames: frames,
    hasAudio: info.hasAudio,
  });
}
