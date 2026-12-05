import { describe, expect, it } from 'vitest';
import { formatAudioTime } from '../ui/audioTime.js';
import {
  computeWaveformPeaks,
  encodeWav,
  validateTrimRegion,
} from '../ui/audioWav.js';

describe('formatAudioTime', () => {
  it('formats seconds as m:ss', () => {
    expect(formatAudioTime(0)).toBe('0:00');
    expect(formatAudioTime(3)).toBe('0:03');
    expect(formatAudioTime(65)).toBe('1:05');
    expect(formatAudioTime(3723)).toBe('62:03');
  });

  it('guards non-finite values', () => {
    expect(formatAudioTime(NaN)).toBe('0:00');
    expect(formatAudioTime(-4)).toBe('0:00');
  });
});

describe('audioWav helpers', () => {
  it('validateTrimRegion accepts a valid slice', () => {
    expect(validateTrimRegion(0.5, 2.5, 4)).toEqual({
      ok: true,
      start: 0.5,
      end: 2.5,
    });
  });

  it('encodeWav writes a RIFF header', () => {
    const fakeBuffer = {
      numberOfChannels: 1,
      sampleRate: 44100,
      length: 4,
      getChannelData: () => new Float32Array([0, 0.5, -0.5, 0]),
    };
    const wav = encodeWav(fakeBuffer);
    const bytes = new Uint8Array(wav);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(wav.byteLength).toBe(44 + 8);
  });

  it('computeWaveformPeaks returns normalized bars', () => {
    const data = new Float32Array(100);
    data[10] = 1;
    const fakeBuffer = {
      numberOfChannels: 1,
      length: 100,
      getChannelData: () => data,
    };
    const peaks = computeWaveformPeaks(fakeBuffer, 10);
    expect(peaks).toHaveLength(10);
    expect(Math.max(...peaks)).toBeCloseTo(1);
  });
});
