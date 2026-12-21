/**
 * Visual FX OpenArt progress. The CLI wait does not stream a live percent, so
 * estimate and generate reuse the OpenArt phase crawl, then download and import
 * sit near the end until the sheet is applied.
 */
import {
  openArtGenerationProgress,
  openArtProgressIsActive,
} from '../openart/openArtProgress.js';

const PARTICLE_ACTIVE = new Set(['estimating', 'submitting', 'running', 'downloading', 'importing']);

/**
 * @param {{
 *   phase?: string|null,
 *   busyStartedAt?: number|null,
 *   now?: number,
 *   label?: string|null,
 * }} opts
 * @returns {{ visible: boolean, percent: number, label: string } | null}
 */
export function particleOpenArtProgress({
  phase = null,
  busyStartedAt = null,
  now = Date.now(),
  label = null,
} = {}) {
  const p = String(phase || '');
  if (p === 'downloading') {
    return { visible: true, percent: 94, label: label || 'Downloading…' };
  }
  if (p === 'importing') {
    return { visible: true, percent: 97, label: label || 'Importing…' };
  }
  const base = openArtGenerationProgress({ phase: p, busyStartedAt, now });
  if (!base) return null;
  return label ? { ...base, label } : base;
}

export function particleOpenArtProgressIsActive(phase) {
  return PARTICLE_ACTIVE.has(String(phase || '')) || openArtProgressIsActive(phase);
}

/** Map a generate progress line onto the bar phase. */
export function particleOpenArtPhaseFromProgress(message) {
  const text = String(message || '');
  if (text.startsWith('Downloading')) return 'downloading';
  if (text.startsWith('Importing')) return 'importing';
  if (text.startsWith('Generating')) return 'running';
  return null;
}
