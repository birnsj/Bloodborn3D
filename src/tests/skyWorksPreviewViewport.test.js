import { describe, expect, it } from 'vitest';
import { clampViewportPrefs } from '../editor/viewport/viewportPrefs.js';
import { skyWorksPreviewOpenPrefs } from '../editor/skybox/skyWorksPreviewViewport.js';

describe('Sky Works preview open layout', () => {
  it('opens a saved four-pane layout as one perspective pane', () => {
    const saved = clampViewportPrefs({ layoutMode: 'quad', activePaneId: 'pane-2' });
    const opened = skyWorksPreviewOpenPrefs(saved);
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
    expect(skyWorksPreviewOpenPrefs(saved)).toBe(saved);
  });

  it('keeps the other pane cameras so the layout buttons can show them', () => {
    const saved = clampViewportPrefs({ layoutMode: 'quad' });
    const opened = skyWorksPreviewOpenPrefs(saved, { skyScene: true });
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
    const opened = skyWorksPreviewOpenPrefs(saved, { skyScene: true });
    expect(opened.panes[0].cameraMode).toBe('perspective');
    expect(opened.panes[0].position).toEqual([6, 5, 8]);
    expect(opened.panes[0].frustumSize).toBe(12);
  });
});
