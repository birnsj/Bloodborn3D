import { describe, expect, it } from 'vitest';
import { clampViewportPrefs } from '../editor/viewport/viewportPrefs.js';
import {
  ensureOwnedMapFraming,
  isInflatedOwnedMapPane,
  ownedMapHomePose,
  ownedMapOpenPrefs,
} from '../editor/ownedMap/ownedMapViewPrefs.js';

describe('owned map viewport prefs', () => {
  it('opens a saved four-pane layout as one perspective pane', () => {
    const saved = clampViewportPrefs({ layoutMode: 'quad', activePaneId: 'pane-2' });
    const opened = ownedMapOpenPrefs(saved, { meterFraming: false });
    expect(opened).not.toBe(saved);
    expect(opened.layoutMode).toBe('single');
    expect(opened.activePaneId).toBe('pane-0');
    expect(opened.maximizedPaneId).toBeNull();
    expect(opened.panes[0].cameraMode).toBe('perspective');
    expect(opened.panes.map((pane) => pane.cameraMode)).toEqual([
      'perspective',
      'top',
      'front',
      'right',
    ]);
  });

  it('leaves an already-open perspective pane unchanged', () => {
    const saved = clampViewportPrefs({ layoutMode: 'single', activePaneId: 'pane-0' });
    expect(ownedMapOpenPrefs(saved, { meterFraming: false })).toBe(saved);
  });

  it('keeps the other pane cameras so the layout chips can show them', () => {
    const saved = clampViewportPrefs({ layoutMode: 'quad' });
    const opened = ownedMapOpenPrefs(saved);
    const split = clampViewportPrefs({ ...opened, layoutMode: 'quad' });
    expect(split.layoutMode).toBe('quad');
    expect(split.panes.map((pane) => pane.cameraMode)).toEqual([
      'perspective',
      'top',
      'front',
      'right',
    ]);
  });

  it('re-homes a sky-scene pane that was left on a named view', () => {
    const saved = clampViewportPrefs({
      layoutMode: 'single',
      panes: [{ id: 'pane-0', cameraMode: 'top', position: [0, 20, 0], target: [0, 0, 0] }],
    });
    const opened = ownedMapOpenPrefs(saved);
    expect(opened.panes[0].cameraMode).toBe('perspective');
    expect(opened.panes[0].position).toEqual([6, 5, 8]);
    expect(opened.panes[0].frustumSize).toBe(12);
  });

  it('keeps Level-meter cameras and re-homes leftover ×100 framing', () => {
    const home = ownedMapHomePose('perspective');
    expect(home.position).toEqual([6, 5, 8]);
    expect(home.frustumSize).toBe(12);
    expect(isInflatedOwnedMapPane({
      position: [6, 5, 8],
      target: [0, 1.5, 0],
      frustumSize: 12,
      cameraMode: 'perspective',
    })).toBe(false);
    expect(isInflatedOwnedMapPane({
      ...home,
      cameraMode: 'perspective',
    })).toBe(false);
    expect(isInflatedOwnedMapPane({
      position: [3500, 2200, 4500],
      target: [0, 100, 0],
      frustumSize: 500,
      cameraMode: 'perspective',
    })).toBe(true);
    const meter = {
      layoutMode: 'single',
      panes: [{
        id: 'pane-0',
        cameraMode: 'perspective',
        position: [6, 5, 8],
        target: [0, 1.5, 0],
        frustumSize: 12,
      }],
    };
    expect(ensureOwnedMapFraming(meter)).toBe(meter);
    const inflated = {
      layoutMode: 'single',
      panes: [{
        id: 'pane-0',
        cameraMode: 'perspective',
        position: [3500, 2200, 4500],
        target: [0, 100, 0],
        frustumSize: 500,
      }],
    };
    const framed = ensureOwnedMapFraming(inflated);
    expect(framed).not.toBe(inflated);
    expect(framed.panes[0].frustumSize).toBe(home.frustumSize);
    expect(framed.panes[0].position[0]).toBe(home.position[0]);
    expect(ensureOwnedMapFraming(framed)).toBe(framed);
  });

});
