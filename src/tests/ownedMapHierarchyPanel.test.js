// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h, useEffect, useState } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { OwnedMapHierarchyPanel } from '../editor/ownedMap/OwnedMapHierarchyPanel.jsx';
import { nextOwnedMapActorName } from '../editor/ownedMap/ownedMapHierarchy.js';
import { buildCreationCategories } from '../editor/creation/creationTools.js';
import { loadCreationToolbarPrefs } from '../editor/creation/creationToolbarPrefs.js';

const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { handleOwnedMapKeyDown } = await import('../editor/ownedMap/useOwnedMapHotkeys.js');

afterEach(async () => {
  await cleanupMounted();
});

const menuItem = (label) => [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')]
  .find((item) => item.querySelector('.bb-ctx-menu__label')?.textContent.trim() === label) || null;

const dialogButton = (label) => [...document.querySelectorAll('.bb-dialog button')]
  .find((button) => button.textContent.trim() === label) || null;

function Harness({
  session,
  sockets = null,
  selectedSocketId = null,
  onSelectSocket = null,
  onAddSocket = null,
  onRemoveSocket = null,
  characterConstruction = false,
}) {
  const [snap, setSnap] = useState(() => session.snapshot());
  useEffect(() => session.subscribe(() => setSnap(session.snapshot())), [session]);
  return h(OwnedMapHierarchyPanel, {
    session,
    world: snap.world,
    selectedActorIds: snap.selectedActorIds,
    sockets,
    selectedSocketId,
    onSelectSocket,
    onAddSocket,
    onRemoveSocket,
    characterConstruction,
  });
}

async function mountHierarchy(session, props = {}) {
  return mount(
    h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(Harness, { session, ...props }))),
  );
}

async function openAdd(container) {
  await click(buttonByText(container, 'Add'));
  await act(async () => {
    await new Promise((resolve) => { window.requestAnimationFrame(resolve); });
  });
}

async function rightClick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
  });
}

describe('owned map hierarchy panel', () => {
  it('reuses the Level Editor primitive list on the Add menu', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const { container } = await mountHierarchy(session);
    const expected = (buildCreationCategories([], {
      showAllShapes: loadCreationToolbarPrefs().showAllShapes === true,
    }).find((category) => category.id === 'geometry')?.tools || [])
      .filter((tool) => tool.placeKind === 'primitive')
      .map((tool) => tool.label);
    await openAdd(container);
    await click(menuItem('Shape'));
    const flyout = [...document.querySelectorAll('.bb-ctx-menu--flyout [role="menuitem"] .bb-ctx-menu__label')]
      .map((label) => label.textContent.trim());
    expect(flyout).toEqual(expected);
    expect(expected.length).toBeGreaterThan(0);
  });

  it('names shapes Box, Box 1, Box 2 without Copy suffixes', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    expect(nextOwnedMapActorName(session.world, 'Box')).toBe('Box');
    session.placePrimitive('box');
    expect(session.world.actors.map((actor) => actor.name)).toEqual(['Box']);
    session.placePrimitive('box');
    session.placePrimitive('box');
    expect(session.world.actors.map((actor) => actor.name)).toEqual(['Box', 'Box 1', 'Box 2']);
  });

  it('keeps Add, Folder and Collapse All on one toolbar and creates under the selection', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    session.selectActor(mesh.id);
    const { container } = await mountHierarchy(session);

    const toolbar = [...container.querySelectorAll('.bb-hierarchy-toolbar button')]
      .map((button) => button.textContent.trim());
    expect(toolbar).toEqual(['Add', 'Folder', 'Collapse All']);
    expect(buttonByText(container, 'Remove')).toBeNull();
    expect(buttonByText(container, 'Socket')).toBeNull();

    await openAdd(container);
    expect(menuItem('Folder')).toBeNull();
    expect(menuItem('Shape')).toBeTruthy();
    expect(menuItem('Socket')).toBeNull();

    await click(buttonByText(container, 'Folder'));
    const input = document.querySelector('.bb-dialog__input');
    expect(input.value).toBe('Folder');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const folder = session.world.actors.find((actor) => actor.getComponent('Cell'));
    expect(folder.name).toBe('Folder');
    expect(folder.parentId).toBe(mesh.id);

    await act(async () => { session.selectActor(mesh.id); });
    await openAdd(container);
    await click(menuItem('Shape'));
    await click(menuItem('Box Prim'));
    const box = session.world.actors.find((actor) => actor.name === 'Box');
    expect(box.parentId).toBe(mesh.id);
    expect(box.getComponent('PrimitiveMesh')).toBeTruthy();

    session.undo();
    expect(session.world.getActor(box.id)).toBeNull();
    session.undo();
    expect(session.world.actors.find((actor) => actor.getComponent('Cell'))).toBeFalsy();
  });

  it('adds a Prefab socket from Add and deletes it from the context menu or keyboard', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    session.selectActor(mesh.id);
    let sockets = [];
    let selectedSocketId = null;
    const onAddSocket = (parentId) => {
      const socket = { id: 'sock_1', name: 'Socket', parentId };
      sockets = [...sockets, socket];
      selectedSocketId = socket.id;
      session.selectActor(null);
      return socket;
    };
    const onRemoveSocket = (id) => {
      sockets = sockets.filter((socket) => socket.id !== id);
      if (selectedSocketId === id) selectedSocketId = null;
    };
    const { container, rerender } = await mountHierarchy(session, {
      sockets,
      selectedSocketId,
      onSelectSocket: (id) => { selectedSocketId = id; },
      onAddSocket,
      onRemoveSocket,
    });

    await openAdd(container);
    expect(menuItem('Socket')).toBeTruthy();
    await click(menuItem('Socket'));
    await rerender(
      h(EditorDialogProvider, null,
        h(EditorContextMenuProvider, null, h(Harness, {
          session,
          sockets,
          selectedSocketId,
          onSelectSocket: (id) => { selectedSocketId = id; },
          onAddSocket,
          onRemoveSocket,
        }))),
    );
    expect(container.textContent).toContain('Socket');

    const socketRow = [...container.querySelectorAll('.bb-owned-map-hierarchy__row')]
      .find((row) => row.textContent.includes('socket'));
    await rightClick(socketRow);
    await click(menuItem('Delete'));
    expect(sockets).toEqual([]);

    sockets = [{ id: 'sock_2', name: 'Socket', parentId: mesh.id }];
    selectedSocketId = 'sock_2';
    session.selectActor(null);
    await rerender(
      h(EditorDialogProvider, null,
        h(EditorContextMenuProvider, null, h(Harness, {
          session,
          sockets,
          selectedSocketId,
          onSelectSocket: (id) => { selectedSocketId = id; },
          onAddSocket,
          onRemoveSocket,
        }))),
    );
    await act(async () => {
      handleOwnedMapKeyDown(
        { key: 'Delete', preventDefault() {} },
        {
          session,
          onDelete: () => {
            if (!selectedSocketId) return false;
            onRemoveSocket(selectedSocketId);
            return true;
          },
        },
      );
    });
    expect(sockets).toEqual([]);
  });

  it('deletes an actor from the context menu and with Delete, then undoes', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Sky');
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    session.selectActor(mesh.id);
    const { container } = await mountHierarchy(session);

    const row = [...container.querySelectorAll('.bb-owned-map-hierarchy__node')]
      .find((node) => node.textContent.includes('Crate'));
    await rightClick(row);
    await click(menuItem('Delete'));
    await click(dialogButton('Delete'));
    expect(session.world.getActor(mesh.id)).toBeNull();
    session.undo();
    expect(session.world.getActor(mesh.id)).toBeTruthy();

    session.selectActor(mesh.id);
    await act(async () => {
      handleOwnedMapKeyDown({ key: 'Delete', preventDefault() {} }, { session });
    });
    expect(session.world.getActor(mesh.id)).toBeNull();
    session.undo();
    expect(session.world.getActor(mesh.id)).toBeTruthy();
  });

  it('lists Static Mesh, Skeletal Mesh and Socket when Character construction is on', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Character');
    const { container } = await mountHierarchy(session, {
      characterConstruction: true,
      onAddSocket: () => {},
    });
    await openAdd(container);
    expect(menuItem('Static Mesh')).toBeTruthy();
    expect(menuItem('Skeletal Mesh')).toBeTruthy();
    expect(menuItem('Socket')).toBeTruthy();
    expect(menuItem('Shape')).toBeFalsy();
    await click(menuItem('Skeletal Mesh'));
    expect(session.world.actors).toHaveLength(1);
    expect(session.world.actors[0].tags).toContain('skeletal');
    expect(session.world.actors[0].getComponent('StaticMesh').assetId).toBeNull();
  });
});
