/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { MinimizedWindowTray } from '../editor/layout/MinimizedWindowTray.jsx';
import {
  closeMinimizedWindow,
  getMinimizedWindowTray,
  resetMinimizedWindowTray,
  restoreMinimizedWindow,
  upsertMinimizedWindow,
} from '../ui/minimizedWindowTrayStore.js';
import { EditorSettingsProvider } from '../editor/EditorSettingsContext.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

afterEach(async () => {
  resetMinimizedWindowTray();
  await act(async () => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe('minimized window tray', () => {
  it('stays hidden while empty and restores a chip click', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(EditorSettingsProvider, null, h(MinimizedWindowTray)));
    });
    expect(container.querySelector('.bb-minimized-tray')).toBeNull();

    let restored = 0;
    upsertMinimizedWindow({
      id: 'materials',
      title: 'Verify Wall',
      kind: 'materials',
      restore: () => { restored += 1; },
    });
    await act(async () => {
      root.render(h(EditorSettingsProvider, null, h(MinimizedWindowTray)));
    });
    const tray = container.querySelector('.bb-minimized-tray');
    expect(tray).toBeTruthy();
    expect(tray.getAttribute('aria-label')).toBe('Minimized windows');
    expect(tray.querySelector('.bb-minimized-tray__label')?.textContent).toBe('Minimized');
    const chip = tray.querySelector('.bb-minimized-tray__chip');
    expect(chip.classList.contains('bb-minimized-tray__chip--tinted')).toBe(true);
    expect(chip.style.getPropertyValue('--bb-tray-chip')).toBe('#d4a574');
    expect(chip.querySelector('.bb-minimized-tray__icon')).toBeNull();
    const restore = chip.querySelector('.bb-minimized-tray__restore');
    expect(restore.textContent).toBe('Verify Wall');
    await act(async () => { restore.click(); });
    expect(restored).toBe(1);
  });

  it('closes a chip without restoring it first', () => {
    let closed = 0;
    upsertMinimizedWindow({
      id: 'sky',
      title: 'Studio HDR',
      restore: () => {},
      close: () => { closed += 1; },
    });
    closeMinimizedWindow('sky');
    expect(closed).toBe(1);
    expect(getMinimizedWindowTray()).toHaveLength(0);
    restoreMinimizedWindow('sky');
    expect(closed).toBe(1);
  });
});
