// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h, useEffect, useState } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { OwnedMapHierarchyPanel } from '../editor/ownedMap/OwnedMapHierarchyPanel.jsx';

const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');

afterEach(async () => {
  await cleanupMounted();
});

function Harness({ session }) {
  const [snap, setSnap] = useState(() => session.snapshot());
  useEffect(() => session.subscribe(() => setSnap(session.snapshot())), [session]);
  return h(OwnedMapHierarchyPanel, {
    session,
    world: snap.world,
    selectedActorIds: snap.selectedActorIds,
  });
}

async function mountHierarchy(session) {
  return mount(
    h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(Harness, { session }))),
  );
}

describe('owned map hierarchy panel', () => {
  it('shows the character-style toolbar and adds a folder under the selection', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    session.selectActor(mesh.id);
    const { container } = await mountHierarchy(session);

    expect(buttonByText(container, 'Folder')).toBeTruthy();
    expect(buttonByText(container, 'Collapse All')).toBeTruthy();
    expect(buttonByText(container, 'Add')).toBeTruthy();
    expect(buttonByText(container, 'Remove')).toBeTruthy();
    expect(container.textContent).toContain('Crate');

    await click(buttonByText(container, 'Add'));
    const folder = session.world.actors.find((actor) => actor.getComponent('Cell'));
    expect(folder).toBeTruthy();
    expect(folder.parentId).toBe(mesh.id);
    expect(container.textContent).toContain('Folder');

    await click(buttonByText(container, 'Remove'));
    expect(session.world.getActor(folder.id)).toBeNull();
    expect(session.world.getActor(mesh.id)).toBeTruthy();
  });
});
