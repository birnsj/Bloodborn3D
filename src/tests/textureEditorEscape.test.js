// @vitest-environment jsdom
/**
 * Texture Editor Escape: closes the editor only for Escape pressed inside it, never while a
 * dialog (including its own unsaved prompt) is open. Mocked preview and inspector.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => ({ gridSize: 100 }) }));
vi.mock('../editor/assets/TexturePreviewCanvas.jsx', () => ({ TexturePreviewCanvas: () => null }));
vi.mock('../editor/assets/TextureInspector.jsx', () => ({ TextureInspector: () => null }));
vi.mock('../editor/assets/AssetThumbnail.jsx', () => ({ AssetThumbnail: () => null }));
vi.mock('../editor/layout/EditorIdentityBar.jsx', () => ({ EditorIdentityBar: () => null }));

const { TextureEditor } = await import('../editor/assets/TextureEditor.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const asset = { id: 'tex_a', type: 'texture', name: 'A', path: 'textures/a.png', meta: {} };

let container;
let root;
let onClose;

beforeEach(async () => {
  onClose = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(TextureEditor, { asset, onClose, updateTextureMeta: async () => {}, notify: () => {} }));
  });
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  document.body.replaceChildren();
});

function escapeFrom(target) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

const insideEditor = () => container.querySelector('[data-texture-editor]');

describe('Texture Editor Escape', () => {
  it('closes for Escape pressed inside the editor', () => {
    escapeFrom(insideEditor());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('takes focus when the picture is clicked, so the next Escape closes it', () => {
    const picture = insideEditor().appendChild(document.createElement('div'));
    // The real preview cancels the default, which is what stops the browser moving focus.
    picture.addEventListener('pointerdown', (event) => event.preventDefault());
    act(() => {
      picture.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(insideEditor());
    escapeFrom(document.activeElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves Escape alone elsewhere in the app', () => {
    const outside = document.body.appendChild(document.createElement('button'));
    const event = escapeFrom(outside);
    expect(onClose).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves Escape to an open dialog, and to a field', () => {
    const field = insideEditor().appendChild(document.createElement('input'));
    escapeFrom(field);
    const dialog = document.body.appendChild(document.createElement('div'));
    dialog.className = 'bb-dialog-root';
    escapeFrom(insideEditor());
    escapeFrom(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });
});
