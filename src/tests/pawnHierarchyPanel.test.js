// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h, useState } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { createDefaultPlayerPawnHierarchy } from '../characters/playerPawnHierarchy.js';
import { PawnHierarchyPanel } from '../editor/characters/PawnHierarchyPanel.jsx';

const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');

afterEach(async () => {
  await cleanupMounted();
});

const menuItem = (label) => [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')]
  .find((item) => item.querySelector('.bb-ctx-menu__label')?.textContent.trim() === label) || null;

const dialogButton = (label) => [...document.querySelectorAll('.bb-dialog button')]
  .find((button) => button.textContent.trim() === label) || null;

function Harness({ initial, onPawn, selectedId, onSelectNode }) {
  const [pawn, setPawn] = useState(initial);
  return h(PawnHierarchyPanel, {
    pawn,
    selectedId,
    onSelectNode,
    onChange: (next) => {
      setPawn(next);
      onPawn?.(next);
    },
  });
}

async function mountPawn(props = {}) {
  const initial = createDefaultPlayerPawnHierarchy();
  return mount(
    h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(Harness, { initial, ...props }))),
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

async function pressDelete(el) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  });
}

function nodeRow(container, name) {
  return [...container.querySelectorAll('.bb-characters__pawn-node-row')]
    .find((row) => row.querySelector('.bb-characters__pawn-node-name')?.textContent.trim() === name) || null;
}

describe('pawn hierarchy panel', () => {
  it('keeps Add, Category and Collapse All on one toolbar', async () => {
    const { container } = await mountPawn();
    const toolbar = [...container.querySelectorAll('.bb-hierarchy-toolbar button')]
      .map((button) => button.textContent.trim());
    expect(toolbar).toEqual(['Add', 'Category', 'Collapse All']);
    expect(buttonByText(container, 'Remove')).toBeNull();
    expect(buttonByText(container, 'Capsule')).toBeNull();
  });

  it('adds a socket under the selection and collision shapes under Collision', async () => {
    let pawn = createDefaultPlayerPawnHierarchy();
    const { container } = await mountPawn({ onPawn: (next) => { pawn = next; } });

    await click(nodeRow(container, 'Mesh').querySelector('.bb-characters__pawn-node'));
    await openAdd(container);
    expect(menuItem('Socket')).toBeTruthy();
    expect(menuItem('Capsule')).toBeTruthy();
    expect(menuItem('Sphere')).toBeTruthy();
    expect(menuItem('Box')).toBeTruthy();
    expect(menuItem('Cylinder')).toBeTruthy();
    expect(menuItem('Folder')).toBeNull();

    await click(menuItem('Socket'));
    const socket = pawn.nodes.find((node) => node.name === 'Socket');
    expect(socket.parentId).toBe('mesh');

    await click(nodeRow(container, 'Mesh').querySelector('.bb-characters__pawn-node'));
    await openAdd(container);
    await click(menuItem('Capsule'));
    const capsule = pawn.nodes.find((node) => node.name === 'Capsule');
    expect(capsule.parentId).toBe('collision');
    expect(capsule.shape).toBe('capsule');
  });

  it('adds a category under Attachments with the existing name dialog', async () => {
    let pawn = createDefaultPlayerPawnHierarchy();
    const { container } = await mountPawn({ onPawn: (next) => { pawn = next; } });

    await click(buttonByText(container, 'Category'));
    const input = document.querySelector('.bb-dialog__input');
    expect(input.value).toBe('New Category');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const category = pawn.nodes.find((node) => node.name === 'New Category');
    expect(category.parentId).toBe('attachments');
  });

  it('disables Socket on Add when Camera is selected', async () => {
    const { container } = await mountPawn();
    await click(nodeRow(container, 'Camera').querySelector('.bb-characters__pawn-node'));
    await openAdd(container);
    expect(menuItem('Socket').disabled).toBe(true);
    expect(menuItem('Capsule').disabled).toBe(false);
  });

  it('deletes a custom node from the context menu and with Delete', async () => {
    let pawn = createDefaultPlayerPawnHierarchy();
    const { container } = await mountPawn({ onPawn: (next) => { pawn = next; } });

    await click(nodeRow(container, 'Mesh').querySelector('.bb-characters__pawn-node'));
    await openAdd(container);
    await click(menuItem('Socket'));
    const first = pawn.nodes.find((node) => node.name === 'Socket');
    expect(first.parentId).toBe('mesh');

    await rightClick(nodeRow(container, 'Socket'));
    expect(menuItem('Delete')).toBeTruthy();
    await click(menuItem('Delete'));
    await click(dialogButton('Delete'));
    expect(pawn.nodes.some((node) => node.id === first.id)).toBe(false);

    await click(nodeRow(container, 'Mesh').querySelector('.bb-characters__pawn-node'));
    await openAdd(container);
    await click(menuItem('Socket'));
    const second = pawn.nodes.find((node) => node.name === 'Socket');
    expect(second).toBeTruthy();

    await pressDelete(container.querySelector('.bb-characters__pawn'));
    expect(pawn.nodes.some((node) => node.id === second.id)).toBe(false);
    expect(pawn.nodes.some((node) => node.id === 'collision_body')).toBe(true);
  });
});
