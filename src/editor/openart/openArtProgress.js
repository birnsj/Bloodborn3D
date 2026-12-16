/**
 * OpenArt Result Preview progress. The CLI wait does not stream a live percent,
 * so we map phase milestones and (while running) a soft elapsed-time crawl that
 * asymptotes under 100% until the job finishes.
 */

const ACTIVE = new Set(['estimating', 'submitting', 'running']);

/**
 * @param {{
 *   phase?: string|null,
 *   busyStartedAt?: number|null,
 *   now?: number,
 *   isVideo?: boolean,
 *   jobStatus?: string|null,
 * }} opts
 * @returns {{ visible: boolean, percent: number, label: string } | null}
 */
export function openArtGenerationProgress({
  phase = null,
  busyStartedAt = null,
  now = Date.now(),
  isVideo = false,
  jobStatus = null,
} = {}) {
  const p = String(phase || '');
  if (!ACTIVE.has(p)) return null;

  if (p === 'estimating') {
    return { visible: true, percent: 14, label: 'Estimating cost…' };
  }
  if (p === 'submitting') {
    return { visible: true, percent: 28, label: 'Submitting…' };
  }

  const elapsed = Math.max(0, Number(now) - Number(busyStartedAt || now));
  // Image jobs often finish in under a minute; video waits are longer.
  const horizonMs = isVideo ? 180_000 : 70_000;
  const t = Math.min(1, elapsed / horizonMs);
  // 36% → ~92% without claiming certainty.
  const percent = Math.round(36 + 56 * (1 - Math.exp(-2.4 * t)));
  const status = jobStatus && jobStatus !== 'submitted' ? String(jobStatus) : null;
  return {
    visible: true,
    percent,
    label: status ? `Generating (${status})…` : 'Generating…',
  };
}

export function openArtProgressIsActive(phase) {
  return ACTIVE.has(String(phase || ''));
}
