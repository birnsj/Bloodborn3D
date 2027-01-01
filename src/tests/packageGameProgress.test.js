/**
 * Package Game progress percents follow the packaging stages.
 */
import { describe, expect, it } from 'vitest';
import { packageGamePercent, packageGameStageLabel } from '../editor/packageGame/packageGameProgress.js';

describe('package game progress', () => {
  it('raises the percent as packaging moves from build to write to done', () => {
    expect(packageGamePercent('building')).toBeLessThan(packageGamePercent('planning'));
    expect(packageGamePercent('planning')).toBeLessThan(packageGamePercent('writing'));
    expect(packageGamePercent('writing')).toBeLessThan(packageGamePercent('done'));
    expect(packageGamePercent('done')).toBe(100);
    expect(packageGamePercent('building', 'ok')).toBe(100);
  });

  it('names the current packaging stage', () => {
    expect(packageGameStageLabel('building')).toMatch(/Building/);
    expect(packageGameStageLabel('planning')).toMatch(/Collecting/);
    expect(packageGameStageLabel('writing')).toMatch(/Writing/);
    expect(packageGameStageLabel('done', 'ok')).toMatch(/ready/);
  });
});
