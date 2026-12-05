/**
 * Browser-safe WAV encode / trim / waveform peaks (no npm codecs).
 */

/** Validate trim region in seconds. */
export function validateTrimRegion(startSec, endSec, durationSec) {
  const start = Number(startSec);
  const end = Number(endSec);
  const dur = Number(durationSec);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return { ok: false, error: 'In/Out times are required' };
  }
  if (!Number.isFinite(dur) || dur <= 0) {
    return { ok: false, error: 'Audio duration is unknown' };
  }
  if (start < 0 || end > dur + 0.05) {
    return { ok: false, error: 'Region is outside the clip' };
  }
  if (end - start < 0.05) {
    return { ok: false, error: 'Region must be at least 50ms' };
  }
  return {
    ok: true,
    start: Math.max(0, start),
    end: Math.min(dur, end),
  };
}

/**
 * Decode an audio URL into an AudioBuffer.
 * @param {string} url
 * @param {typeof AudioContext} [AudioContextCtor]
 */
export async function decodeAudioUrl(url, AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext) {
  if (!url) throw new Error('Audio URL is required');
  if (!AudioContextCtor) throw new Error('Web Audio is unavailable');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load audio (${res.status})`);
  const buf = await res.arrayBuffer();
  const ctx = new AudioContextCtor();
  try {
    return await ctx.decodeAudioData(buf.slice(0));
  } finally {
    try { await ctx.close(); } catch { /* ignore */ }
  }
}

/**
 * Peak bars for waveform UI (normalized 0..1).
 * @param {AudioBuffer} audioBuffer
 * @param {number} [barCount=128]
 */
export function computeWaveformPeaks(audioBuffer, barCount = 128) {
  if (!audioBuffer?.length) return [];
  const count = Math.max(8, Math.min(512, Math.floor(barCount) || 128));
  const channels = Math.max(1, audioBuffer.numberOfChannels);
  const length = audioBuffer.length;
  const block = Math.max(1, Math.floor(length / count));
  const peaks = new Array(count).fill(0);
  for (let i = 0; i < count; i += 1) {
    const start = i * block;
    const end = Math.min(length, start + block);
    let peak = 0;
    for (let c = 0; c < channels; c += 1) {
      const data = audioBuffer.getChannelData(c);
      for (let s = start; s < end; s += 1) {
        const v = Math.abs(data[s]);
        if (v > peak) peak = v;
      }
    }
    peaks[i] = peak;
  }
  const max = peaks.reduce((m, v) => (v > m ? v : m), 0) || 1;
  return peaks.map((v) => v / max);
}

/**
 * Slice an AudioBuffer with optional linear fades (ms).
 * @returns {AudioBuffer}
 */
export function trimAudioBuffer(audioBuffer, {
  startSec = 0,
  endSec = null,
  fadeInMs = 0,
  fadeOutMs = 0,
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
} = {}) {
  const validated = validateTrimRegion(
    startSec,
    endSec == null ? audioBuffer.duration : endSec,
    audioBuffer.duration,
  );
  if (!validated.ok) {
    const err = new Error(validated.error);
    err.code = 'INVALID_REGION';
    throw err;
  }
  const rate = audioBuffer.sampleRate;
  const startSample = Math.floor(validated.start * rate);
  const endSample = Math.min(audioBuffer.length, Math.ceil(validated.end * rate));
  const frameCount = Math.max(1, endSample - startSample);
  const channels = audioBuffer.numberOfChannels;
  const ctx = new AudioContextCtor({ sampleRate: rate });
  let out;
  try {
    out = ctx.createBuffer(channels, frameCount, rate);
  } finally {
    try { void ctx.close(); } catch { /* ignore */ }
  }
  const fadeIn = Math.max(0, Math.min(frameCount, Math.floor((Number(fadeInMs) || 0) / 1000 * rate)));
  const fadeOut = Math.max(0, Math.min(frameCount, Math.floor((Number(fadeOutMs) || 0) / 1000 * rate)));
  for (let c = 0; c < channels; c += 1) {
    const src = audioBuffer.getChannelData(c);
    const dest = out.getChannelData(c);
    for (let i = 0; i < frameCount; i += 1) {
      let sample = src[startSample + i] || 0;
      if (fadeIn > 0 && i < fadeIn) sample *= i / fadeIn;
      if (fadeOut > 0 && i >= frameCount - fadeOut) {
        sample *= (frameCount - 1 - i) / fadeOut;
      }
      dest[i] = sample;
    }
  }
  return out;
}

/** Encode AudioBuffer as 16-bit PCM WAV (ArrayBuffer). */
export function encodeWav(audioBuffer) {
  const channels = audioBuffer.numberOfChannels;
  const rate = audioBuffer.sampleRate;
  const samples = audioBuffer.length;
  const blockAlign = channels * 2;
  const dataSize = samples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < samples; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      const sample = Math.max(-1, Math.min(1, audioBuffer.getChannelData(c)[i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

/**
 * Decode URL → trim → WAV Blob for staging replace.
 */
export async function trimAudioUrlToWavBlob(url, options = {}) {
  const decoded = await decodeAudioUrl(url);
  const trimmed = trimAudioBuffer(decoded, options);
  const wav = encodeWav(trimmed);
  return {
    blob: new Blob([wav], { type: 'audio/wav' }),
    duration: trimmed.duration,
    bytes: wav.byteLength,
  };
}
