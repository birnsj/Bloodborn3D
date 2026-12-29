// @vitest-environment jsdom
/**
 * Level Map / World labels belong to the Level Editor. Avatars and other
 * workspaces keep their own world, so the status bar must not show Test Room there.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import { publishAssetStatus } from '../editor/assets/assetStatusBridge.js';

const fake = vi.hoisted(() => ({
  editor: {
    selectedActorIds: [],
    selectedActor: null,
    gridSize: 25,
    tool: 'select',
    world: { name: 'Test Room', mapMode: 'additive' },
    mode: 'edit',
    status: 'Loaded ragdoll-test-room',
  },
  layout: { uiScale: 100, workspace: 'level' },
}));

vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => fake.editor }));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({ useLayout: () => ({ layout: fake.layout }) }));

const { StatusBar } = await import('../editor/layout/StatusBar.jsx');

afterEach(async () => {
  fake.layout.workspace = 'level';
  await cleanupMounted();
});

describe('StatusBar workspace labels', () => {
  it('shows Asset Browser messages while the status bar is mounted', async () => {
    const setStatus = vi.fn();
    fake.editor.setStatus = setStatus;
    try {
      const { unmount } = await mount(h(StatusBar));
      publishAssetStatus('Placed “Crate” in the Prefab.');
      expect(setStatus).toHaveBeenCalledWith('Placed “Crate” in the Prefab.');
      await unmount();
      publishAssetStatus('ignored');
      expect(setStatus).toHaveBeenCalledTimes(1);
    } finally {
      delete fake.editor.setStatus;
    }
  });

  it('shows the Level map and world while the Level Editor is open', async () => {
    fake.layout.workspace = 'level';
    const { container } = await mount(h(StatusBar));
    expect(container.textContent).toContain('Map: Additive');
    expect(container.textContent).toContain('World: Test Room');
    expect(container.textContent).toContain('Nothing selected');
    expect(container.textContent).toContain('Loaded ragdoll-test-room');
  });

  it('hides the Level map and world while Project Art is open', async () => {
    fake.layout.workspace = 'projectArt';
    const { container } = await mount(h(StatusBar));
    expect(container.textContent).toContain('Project Art');
    expect(container.textContent).not.toContain('Map:');
    expect(container.textContent).not.toContain('World:');
    expect(container.textContent).not.toContain('Test Room');
  });
});
