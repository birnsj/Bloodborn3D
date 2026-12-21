import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  particleOpenArtPhaseFromProgress,
  particleOpenArtProgress,
  particleOpenArtProgressIsActive,
} from '../editor/particles/particleOpenArtProgress.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('particle OpenArt progress', () => {
  it('hides when idle and shows estimate, generate, download, and import', () => {
    expect(particleOpenArtProgress({ phase: null })).toBeNull();
    expect(particleOpenArtProgressIsActive('idle')).toBe(false);
    expect(particleOpenArtProgress({ phase: 'estimating' })).toMatchObject({
      visible: true,
      percent: 14,
    });
    const t0 = 1_700_000_000_000;
    const running = particleOpenArtProgress({
      phase: 'running',
      busyStartedAt: t0,
      now: t0 + 20_000,
      label: 'Generating flipbook (1/1)…',
    });
    expect(running.visible).toBe(true);
    expect(running.percent).toBeGreaterThan(36);
    expect(running.percent).toBeLessThan(100);
    expect(running.label).toBe('Generating flipbook (1/1)…');
    expect(particleOpenArtProgress({ phase: 'downloading' }).percent).toBe(94);
    expect(particleOpenArtProgress({ phase: 'importing' }).percent).toBe(97);
    expect(particleOpenArtPhaseFromProgress('Generating flipbook (1/1)…')).toBe('running');
    expect(particleOpenArtPhaseFromProgress('Downloading flipbook…')).toBe('downloading');
    expect(particleOpenArtPhaseFromProgress('Importing sprite texture…')).toBe('importing');
  });

  it('wires the bar under OpenArt Generate', () => {
    const strip = read('../editor/particles/ParticleAiGenerateStrip.jsx');
    const generateAt = strip.indexOf('OpenArt Generate');
    const progressAt = strip.indexOf('<ParticleOpenArtProgress');
    expect(generateAt).toBeGreaterThan(-1);
    expect(progressAt).toBeGreaterThan(generateAt);
    expect(strip).toContain('particleOpenArtPhaseFromProgress');
  });
});
