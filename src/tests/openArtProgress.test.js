import { describe, expect, it } from 'vitest';
import {
  openArtGenerationProgress,
  openArtProgressIsActive,
} from '../editor/openart/openArtProgress.js';

describe('openArtGenerationProgress', () => {
  it('hides when idle or ready', () => {
    expect(openArtGenerationProgress({ phase: 'idle' })).toBeNull();
    expect(openArtGenerationProgress({ phase: 'ready' })).toBeNull();
    expect(openArtGenerationProgress({ phase: 'estimated' })).toBeNull();
    expect(openArtGenerationProgress({ phase: 'completed' })).toBeNull();
    expect(openArtProgressIsActive('ready')).toBe(false);
  });

  it('shows fixed milestones for estimating and submitting', () => {
    expect(openArtGenerationProgress({ phase: 'estimating' })).toEqual({
      visible: true,
      percent: 14,
      label: 'Estimating cost…',
    });
    expect(openArtGenerationProgress({ phase: 'submitting' })).toEqual({
      visible: true,
      percent: 28,
      label: 'Submitting…',
    });
    expect(openArtProgressIsActive('submitting')).toBe(true);
  });

  it('crawls while running without claiming 100%', () => {
    const t0 = 1_700_000_000_000;
    const early = openArtGenerationProgress({
      phase: 'running',
      busyStartedAt: t0,
      now: t0,
    });
    const later = openArtGenerationProgress({
      phase: 'running',
      busyStartedAt: t0,
      now: t0 + 60_000,
    });
    expect(early.percent).toBeGreaterThanOrEqual(36);
    expect(early.percent).toBeLessThan(50);
    expect(later.percent).toBeGreaterThan(early.percent);
    expect(later.percent).toBeLessThan(100);
    expect(early.label).toBe('Generating…');
  });

  it('includes job status in the running label when useful', () => {
    const p = openArtGenerationProgress({
      phase: 'running',
      busyStartedAt: Date.now(),
      jobStatus: 'processing',
    });
    expect(p.label).toContain('processing');
  });
});
