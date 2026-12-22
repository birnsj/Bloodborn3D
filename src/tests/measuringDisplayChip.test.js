// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { Box3, Scene, Vector3 } from 'three';
import { ViewportShowMenu } from '../editor/viewport/ViewportShowMenu.jsx';
import {
  getMeasuringRigState,
  resetMeasuringRigStoreForTests,
  setMeasuringRigVisible,
} from '../editor/layout/measuringRigStore.js';
import { attachPreviewScaleMarks } from '../editor/preview/previewScaleMarksHost.js';
import { expandBoundsForScaleMarks } from '../editor/meshy/modelPreviewOverlays.js';
import { EditorSettingsProvider } from '../editor/EditorSettingsContext.jsx';
import { useViewportScaleMarks } from '../editor/viewport/useViewportScaleMarks.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

afterEach(async () => {
  setMeasuringRigVisible(false);
  resetMeasuringRigStoreForTests();
  await act(async () => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe('measuring display chip', () => {
  it('toggles the shared Measuring flag from the Show menu', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(ViewportShowMenu, { measuringOnly: true }));
    });
    const show = container.querySelector('button[aria-label="Show"]');
    expect(show).toBeInstanceOf(HTMLButtonElement);
    await act(async () => { show.click(); });
    const row = [...container.querySelectorAll('[role="menuitemcheckbox"]')]
      .find((b) => b.textContent.replace('✓', '').trim() === 'Measuring');
    expect(row).toBeInstanceOf(HTMLButtonElement);
    expect(row.getAttribute('aria-checked')).toBe('false');
    await act(async () => { row.click(); });
    expect(getMeasuringRigState().show).toBe(true);
    expect(row.getAttribute('aria-checked')).toBe('true');
    await act(async () => { row.click(); });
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
    scene.userData.bbShowEditorOverlays = false;
    setMeasuringRigVisible(false);
    setMeasuringRigVisible(true);
    expect(scene.getObjectByName('bbScaleMarks').visible).toBe(false);
    scene.userData.bbShowEditorOverlays = true;
    setMeasuringRigVisible(false);
    expect(scene.getObjectByName('bbScaleMarks')).toBeFalsy();
    detach();
  });

  it('reattaches the Level ruler when the SceneView scene is replaced', async () => {
    const first = new Scene();
    const second = new Scene();
    let scene = first;
    function Probe() {
      useViewportScaleMarks(() => scene);
      return null;
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    setMeasuringRigVisible(true);
    await act(async () => {
      root.render(h(EditorSettingsProvider, null, h(Probe)));
    });
    expect(first.getObjectByName('bbScaleMarks')).toBeTruthy();
    scene = second;
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 80); });
    });
    expect(first.getObjectByName('bbScaleMarks')).toBeFalsy();
    expect(second.getObjectByName('bbScaleMarks')).toBeTruthy();
    expect(second.getObjectByName('bbScaleMarks').userData.editorOnly).toBe(true);
  });

  it('grows a tight preview fit so the Metrics ruler stays in frame', () => {
    const box = new Box3(new Vector3(-0.5, 0, -0.5), new Vector3(0.5, 1, 0.5));
    expandBoundsForScaleMarks(box, 0);
    expect(box.min.x).toBeLessThanOrEqual(-1);
    expect(box.max.x).toBeGreaterThanOrEqual(1);
    expect(box.max.y).toBeGreaterThanOrEqual(3.15);
  });
});
