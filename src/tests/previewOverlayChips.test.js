// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { PreviewOverlayChips } from '../editor/layout/PreviewOverlayChips.jsx';
import {
  getMeasuringRigState,
  setClassicOrbitVisible,
  setShowCameraViewVisible,
  setShowGridVisible,
  setShowRigVisible,
  setShowWeightsVisible,
} from '../editor/layout/measuringRigStore.js';
import {
  getPreviewSkyPrefs,
  resetPreviewSkyPrefsForTests,
  setPreviewSkyPrefs,
} from '../editor/materials/previewSkyPrefs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

async function mount(set) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(PreviewOverlayChips, { set }));
  });
}

const chip = (label) => [...container.querySelectorAll('button')]
  .find((b) => b.getAttribute('aria-label') === label || b.textContent.trim() === label);

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  setShowRigVisible(true);
  setShowWeightsVisible(false);
  setShowGridVisible(true);
  setClassicOrbitVisible(false);
  setShowCameraViewVisible(false);
  resetPreviewSkyPrefsForTests();
  container?.remove();
  root = null;
  container = null;
});

describe('preview overlay chips', () => {
  it('Avatars chips toggle Rig, Weights, Orbit, Sky, and Camera', async () => {
    await mount('characters');
    expect(chip('Show Rig')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Show Weights')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Camera view')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Show Grid')).toBeUndefined();
    await act(async () => { chip('Show Rig').click(); });
    expect(getMeasuringRigState().showRig).toBe(false);
    await act(async () => { chip('Show Weights').click(); });
    expect(getMeasuringRigState().showWeights).toBe(true);
    await act(async () => { chip('Orbit').click(); });
    expect(getMeasuringRigState().classicOrbit).toBe(true);
    await act(async () => { setPreviewSkyPrefs({ sky: 'sunset' }); });
    expect(getPreviewSkyPrefs().skyOn).toBe(true);
    await act(async () => { chip('Sky').click(); });
    expect(getPreviewSkyPrefs().skyOn).toBe(false);
    await act(async () => { chip('Sky').click(); });
    expect(getPreviewSkyPrefs().skyOn).toBe(true);
    await act(async () => { chip('Camera view').click(); });
    expect(getMeasuringRigState().showCameraView).toBe(true);
  });

  it('Motion Shop chips include Grid and Sky, not Camera', async () => {
    await mount('animation');
    expect(chip('Show Grid')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Camera view')).toBeUndefined();
    await act(async () => { chip('Show Grid').click(); });
    expect(getMeasuringRigState().showGrid).toBe(false);
  });

  it('Meshy chips are Rig, Orbit, and Sky', async () => {
    setPreviewSkyPrefs({ skyOn: false });
    await mount('meshy');
    expect(chip('Show Rig')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(chip('Show Weights')).toBeUndefined();
    expect(chip('Camera view')).toBeUndefined();
  });
});
