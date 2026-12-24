// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { ViewportShowMenu } from '../editor/viewport/ViewportShowMenu.jsx';
import {
  getMeasuringRigState,
  rehydrateMeasuringRigStoreForTests,
  resetMeasuringRigStoreForTests,
  setClassicOrbitVisible,
  setShowCameraViewVisible,
  setShowGridVisible,
  setShowWeightsVisible,
} from '../editor/layout/measuringRigStore.js';
import {
  getPreviewSkyPrefs,
  resetPreviewSkyPrefsForTests,
  setPreviewSkyPrefs,
} from '../editor/materials/previewSkyPrefs.js';
import {
  getMaterialPreviewPrefs,
  getParticlePreviewPrefs,
  rehydratePreviewStagePrefsForTests,
  resetPreviewStagePrefsForTests,
  setMaterialPreviewPrefs,
  setParticlePreviewPrefs,
} from '../editor/materials/previewStagePrefs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

async function mount(showSet) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(ViewportShowMenu, { showSet }));
  });
  await act(async () => {
    container.querySelector('button[aria-label="Show"]').click();
  });
}

const row = (label) => [...container.querySelectorAll('[role="menuitemcheckbox"]')]
  .find((b) => b.textContent.replace('✓', '').trim() === label);

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  resetMeasuringRigStoreForTests();
  resetPreviewSkyPrefsForTests();
  resetPreviewStagePrefsForTests();
  container?.remove();
  root = null;
  container = null;
});

describe('preview overlay Show rows', () => {
  it('Avatars Show toggles Rig, Weights, Orbit, Sky, and Camera', async () => {
    await mount('characters');
    expect(row('Rig')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Weights')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Camera')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Grid snap').getAttribute('aria-checked')).toBe('true');
    expect(row('Grid')).toBeUndefined();
    expect(row('Lights')).toBeUndefined();
    await act(async () => { row('Rig').click(); });
    expect(getMeasuringRigState().showRig).toBe(false);
    await act(async () => { row('Weights').click(); });
    expect(getMeasuringRigState().showWeights).toBe(true);
    await act(async () => { row('Orbit').click(); });
    expect(getMeasuringRigState().classicOrbit).toBe(true);
    await act(async () => { setPreviewSkyPrefs({ sky: 'sunset' }); });
    expect(getPreviewSkyPrefs().skyOn).toBe(true);
    await act(async () => { row('Sky').click(); });
    expect(getPreviewSkyPrefs().skyOn).toBe(false);
    await act(async () => { row('Sky').click(); });
    expect(getPreviewSkyPrefs().skyOn).toBe(true);
    await act(async () => { row('Camera').click(); });
    expect(getMeasuringRigState().showCameraView).toBe(true);
  });

  it('Motion Shop Show includes Grid and Sky, not Camera', async () => {
    await mount('animation');
    expect(row('Grid')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Camera')).toBeUndefined();
    await act(async () => { row('Grid').click(); });
    expect(getMeasuringRigState().showGrid).toBe(false);
  });

  it('Meshy Show is Rig, Orbit, and Sky', async () => {
    setPreviewSkyPrefs({ skyOn: false });
    await mount('meshy');
    expect(row('Rig')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Weights')).toBeUndefined();
    expect(row('Camera')).toBeUndefined();
  });

  it('Materials Show is Floor only; Visual FX Show lists its preview flags', async () => {
    await mount('materials');
    expect(row('Floor')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Measuring')).toBeUndefined();
    expect(row('Grid snap')).toBeUndefined();
    expect(row('Rig')).toBeUndefined();
    await act(async () => { row('Floor').click(); });
    expect(getMaterialPreviewPrefs().showFloor).toBe(false);
    await act(async () => { root.unmount(); });
    container.remove();
    await mount('particles');
    expect(row('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Floor')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Pivot')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Fog')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Post Processing')).toBeInstanceOf(HTMLButtonElement);
    expect(row('Lights')).toBeUndefined();
    await act(async () => { row('Pivot').click(); });
    expect(getParticlePreviewPrefs().showPivot).toBe(true);
  });

  it('remembers Measuring, overlay, and stage Show flags across a reload', async () => {
    await mount('characters');
    await act(async () => { row('Measuring').click(); });
    await act(async () => { row('Rig').click(); });
    setShowWeightsVisible(true);
    setShowGridVisible(false);
    setClassicOrbitVisible(true);
    setShowCameraViewVisible(true);
    setMaterialPreviewPrefs({ showFloor: false, shape: 'cube' });
    setParticlePreviewPrefs({ showPivot: true, showFog: true });
    rehydrateMeasuringRigStoreForTests();
    rehydratePreviewStagePrefsForTests();
    expect(getMeasuringRigState().show).toBe(true);
    expect(getMeasuringRigState().showRig).toBe(false);
    expect(getMeasuringRigState().showWeights).toBe(true);
    expect(getMeasuringRigState().showGrid).toBe(false);
    expect(getMeasuringRigState().classicOrbit).toBe(true);
    expect(getMeasuringRigState().showCameraView).toBe(true);
    expect(getMaterialPreviewPrefs()).toEqual({ shape: 'cube', showFloor: false });
    expect(getParticlePreviewPrefs().showPivot).toBe(true);
    expect(getParticlePreviewPrefs().showFog).toBe(true);
  });
});
