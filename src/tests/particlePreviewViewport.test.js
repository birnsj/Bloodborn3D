import { describe, expect, it } from 'vitest';
import { clampViewportPrefs, homePoseForCameraMode } from '../editor/viewport/viewportPrefs.js';
import {
  paneUsesLevelPreviewHome,
  particlePreviewHomePose,
  resetParticlePreviewPane,
  withParticlePreviewHomes,
} from '../editor/particles/particlePreviewViewport.js';

describe('Visual FX preview cameras', () => {
  it('frames a fresh four-pane layout on the effect instead of the Level home', () => {
    const prefs = clampViewportPrefs({ layoutMode: 'quad' });
    expect(prefs.panes.every(paneUsesLevelPreviewHome)).toBe(true);
    const framed = withParticlePreviewHomes(prefs);
    expect(framed).not.toBe(prefs);
    expect(framed.panes[0].position).toEqual(particlePreviewHomePose('perspective').position);
    expect(framed.panes[0].target).toEqual([0, 0.45, 0]);
    expect(framed.panes[1].frustumSize).toBe(3.2);
    expect(framed.panes[1].position).toEqual(particlePreviewHomePose('top').position);
    expect(framed.panes[2].position).not.toEqual(homePoseForCameraMode('front').position);
  });

  it('leaves a pane the user already moved, and Reset restores the particle home', () => {
    const prefs = withParticlePreviewHomes(clampViewportPrefs({ layoutMode: 'quad' }));
    const moved = {
      ...prefs,
      panes: prefs.panes.map((pane, index) => (
        index === 0 ? { ...pane, position: [2.4, 1.6, 3.1] } : pane
      )),
    };
    expect(withParticlePreviewHomes(moved)).toBe(moved);
    const reset = resetParticlePreviewPane(moved.panes[0]);
    expect(reset.position).toEqual([1.8, 1.2, 2.6]);
    expect(reset.target).toEqual([0, 0.45, 0]);
  });
});
