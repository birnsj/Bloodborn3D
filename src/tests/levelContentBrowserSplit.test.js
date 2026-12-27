// @vitest-environment jsdom
/**
 * Level Editor Content Browser panel: Project Art rail under the folder tree when the setting is on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

vi.mock('../editor/layout/ContentBrowser.jsx', () => ({
  ContentBrowser: ({ headActions }) => h(
    'div',
    { 'data-testid': 'content-browser' },
    'Folders',
    headActions,
  ),
}));

vi.mock('../editor/layout/LevelProjectArtRail.jsx', () => ({
  LevelProjectArtRail: () => h('div', { 'data-testid': 'level-project-art' }, 'Project Art'),
}));

const fakeSettings = vi.hoisted(() => ({ showLevelProjectArt: true }));
const patchSettings = vi.hoisted(() => vi.fn((partial) => {
  Object.assign(fakeSettings, partial);
}));

vi.mock('../editor/EditorSettingsContext.jsx', () => ({
  useEditorSettings: () => ({ settings: fakeSettings, patchSettings }),
}));

const { LevelContentBrowserSplit } = await import('../editor/layout/LevelContentBrowserSplit.jsx');

beforeEach(() => {
  localStorage.clear();
  fakeSettings.showLevelProjectArt = true;
  patchSettings.mockClear();
});

afterEach(async () => {
  await cleanupMounted();
  document.body.innerHTML = '';
});

describe('Level Content Browser split', () => {
  it('puts Project Art under the folder tree when the setting is on', async () => {
    const { container } = await mount(h(LevelContentBrowserSplit));
    expect(container.querySelector('[data-testid="content-browser"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="level-project-art"]')).toBeTruthy();
    expect(container.querySelector('.bb-level-content-split')).toBeTruthy();
    expect(container.querySelector('.bb-level-content-split__splitter')).toBeTruthy();
    expect(container.textContent).not.toMatch(/Size/i);
  });

  it('dragging the bar up makes Project Art taller', async () => {
    const { container } = await mount(h(LevelContentBrowserSplit));
    const split = container.querySelector('.bb-level-content-split');
    const height = () => Number.parseFloat(split.style.getPropertyValue('--bb-level-art-h'));
    const bar = container.querySelector('.bb-level-content-split__splitter');
    const before = height();
    const move = new MouseEvent('pointermove', { bubbles: true });
    Object.defineProperty(move, 'movementY', { value: -20 });
    await act(async () => {
      bar.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      bar.dispatchEvent(move);
      bar.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    });
    expect(height()).toBe(before + 20);
  });

  it('keeps only the folder tree when the setting is off', async () => {
    fakeSettings.showLevelProjectArt = false;
    const { container } = await mount(h(LevelContentBrowserSplit));
    expect(container.querySelector('[data-testid="content-browser"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="level-project-art"]')).toBeFalsy();
    expect(container.querySelector('.bb-level-content-split')).toBeFalsy();
  });

  it('turns the Project Art gallery off from the Content Browser Gallery button', async () => {
    const { container } = await mount(h(LevelContentBrowserSplit));
    const button = buttonByText(container, 'Gallery');
    expect(button).toBeTruthy();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    await click(button);
    expect(patchSettings).toHaveBeenCalledWith({ showLevelProjectArt: false });
  });

  it('keeps the Gallery button when the gallery is off so it can be turned back on', async () => {
    fakeSettings.showLevelProjectArt = false;
    const { container } = await mount(h(LevelContentBrowserSplit));
    const button = buttonByText(container, 'Gallery');
    expect(button).toBeTruthy();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await click(button);
    expect(patchSettings).toHaveBeenCalledWith({ showLevelProjectArt: true });
  });
});
