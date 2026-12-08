// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { PreviewSkyOverlay } from '../editor/materials/PreviewSkyOverlay.jsx';

describe('Characters / Animation preview Sky Box overlay', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(props) {
    act(() => {
      root.render(createElement(PreviewSkyOverlay, props));
    });
  }

  it('reports the chosen sky and rotation to the host (preview state lives in the host)', () => {
    const onSkyChange = vi.fn();
    const onSkyRotationChange = vi.fn();
    render({
      sky: 'studio',
      skyRotation: 0,
      onSkyChange,
      onSkyRotationChange,
    });

    expect(container.querySelector('.bb-skybox-controls .bb-toolbar-field')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-controls .bb-select--sky')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-controls .bb-toolbar-slider')).toBeTruthy();

    const select = container.querySelector('.bb-skybox-controls select');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'sunset');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onSkyChange).toHaveBeenCalledWith('sunset');

    const range = container.querySelector('.bb-skybox-controls input[type="range"]');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(range, '90');
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onSkyRotationChange).toHaveBeenCalledWith(90);
  });

});
