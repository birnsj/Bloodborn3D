// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { Scene } from 'three';
import { MeasuringDisplayChip } from '../editor/layout/MeasuringDisplayChip.jsx';
import {
  getMeasuringRigState,
  setMeasuringRigVisible,
} from '../editor/layout/measuringRigStore.js';
import { attachPreviewScaleMarks } from '../editor/preview/previewScaleMarksHost.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

afterEach(async () => {
  setMeasuringRigVisible(false);
  await act(async () => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe('measuring display chip', () => {
  it('toggles the shared Measuring flag from a viewport chip', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(MeasuringDisplayChip));
    });
    const chip = container.querySelector('button');
    expect(chip.textContent).toBe('Measuring');
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await act(async () => { chip.click(); });
    expect(getMeasuringRigState().show).toBe(true);
    expect(chip.classList.contains('is-active')).toBe(true);
    await act(async () => { chip.click(); });
    expect(getMeasuringRigState().show).toBe(false);
  });

  it('adds and removes the height ruler with the shared flag', () => {
    const scene = new Scene();
    const detach = attachPreviewScaleMarks(scene, { editorOnly: true, floorY: -0.6 });
    expect(scene.getObjectByName('bbScaleMarks')).toBeFalsy();
    setMeasuringRigVisible(true);
    const marks = scene.getObjectByName('bbScaleMarks');
    expect(marks).toBeTruthy();
    expect(marks.userData.editorOnly).toBe(true);
    expect(marks.children.some((c) => c.userData?.scaleMarkId === 'wall')).toBe(true);
    setMeasuringRigVisible(false);
    expect(scene.getObjectByName('bbScaleMarks')).toBeFalsy();
    detach();
  });
});
