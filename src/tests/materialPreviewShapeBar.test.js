// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { MaterialPreviewShapeBar } from '../editor/materials/MaterialPreviewShapeBar.jsx';
import { MaterialPreviewStage } from '../editor/materials/MaterialPreviewParts.jsx';
import { PREVIEW_SHAPES } from '../editor/materials/previewDisplayOptions.js';
import { resetPreviewStagePrefsForTests } from '../editor/materials/previewStagePrefs.js';
import { resetPreviewSkyPrefsForTests } from '../editor/materials/previewSkyPrefs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

async function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
}

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  resetPreviewStagePrefsForTests();
  resetPreviewSkyPrefsForTests();
  container?.remove();
  root = null;
  container = null;
});

describe('Material preview shape bar', () => {
  it('shows every preview shape as an unlabeled icon and reports the choice', async () => {
    const chosen = [];
    await mount(h(MaterialPreviewShapeBar, {
      shape: 'sphere',
      onShapeChange: (id) => chosen.push(id),
    }));
    const buttons = [...container.querySelectorAll('[role="radio"]')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(PREVIEW_SHAPES.map((s) => s.label));
    expect(buttons[0].getAttribute('aria-checked')).toBe('true');
    for (const button of buttons) {
      expect(button.textContent.trim()).toBe('');
      expect(button.querySelector('svg')).toBeInstanceOf(SVGElement);
    }

    await act(async () => { buttons.find((b) => b.getAttribute('aria-label') === 'Torus').click(); });
    expect(chosen).toEqual(['torus']);
  });

  it('Materials preview chrome has the shape bar and Floor, without Grid, Snap, or Measuring', async () => {
    await mount(h(MaterialPreviewStage, {
      draft: null,
      shape: 'cube',
      onShapeChange: () => {},
      showFloor: true,
      sky: 'none',
      onSkyChange: () => {},
      skyRotation: 0,
      onSkyRotationChange: () => {},
    }));
    expect(container.querySelector('[role="radiogroup"][aria-label="Preview shape"]')).toBeInstanceOf(HTMLElement);
    expect(container.querySelector('button[aria-label="Cube"]').getAttribute('aria-checked')).toBe('true');
    expect(container.querySelector('button[aria-label="Show"]')).toBeInstanceOf(HTMLButtonElement);
    expect(container.querySelector('button[aria-label="Grid"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Grid snap"]')).toBeNull();
    expect(container.querySelector('.bb-measuring-display-legend')).toBeNull();

    await act(async () => { container.querySelector('button[aria-label="Show"]').click(); });
    const rows = [...container.querySelectorAll('[role="menuitemcheckbox"]')]
      .map((b) => b.textContent.replace('✓', '').trim());
    expect(rows).toEqual(['Floor']);
  });
});
