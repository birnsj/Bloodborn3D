/**
 * Tiny React + jsdom helpers shared by component tests (no Testing Library dependency).
 * Test files using these must start with `// @vitest-environment jsdom`.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mounted = [];

export async function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  const handle = {
    container,
    rerender: async (next) => { await act(async () => { root.render(next); }); },
    unmount: async () => {
      await act(async () => { root.unmount(); });
      container.remove();
    },
  };
  mounted.push(handle);
  return handle;
}

/** Call from afterEach: unmounts everything mounted during the test. */
export async function cleanupMounted() {
  while (mounted.length) await mounted.pop().unmount();
  localStorage.clear();
}

export async function click(el, init = {}) {
  if (!el) throw new Error('click(): element not found');
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
  });
}

export async function keyDown(el, key, init = {}) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

/** Set an <input>/<select> value the way a user edit does, so React's onChange fires. */
export async function setValue(el, value) {
  if (!el) throw new Error('setValue(): element not found');
  const isSelect = el instanceof HTMLSelectElement;
  const proto = isSelect
    ? HTMLSelectElement.prototype
    : el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  await act(async () => {
    setter.call(el, String(value));
    el.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }));
  });
}

export function buttonByText(container, text) {
  return [...container.querySelectorAll('button')]
    .find((b) => b.textContent.trim() === text) || null;
}

export function sectionTitles(container) {
  return [...container.querySelectorAll('.bb-collapse__head')]
    .map((h) => h.textContent.trim());
}

/** Form control inside a `label.bb-field` whose `.bb-field__label` text matches. */
export function fieldControl(container, labelText, selector = 'input, select') {
  const label = [...container.querySelectorAll('label.bb-field')]
    .find((l) => l.querySelector('.bb-field__label')?.textContent.trim() === labelText);
  return label?.querySelector(selector) || null;
}

/** The three X/Y/Z number inputs that follow a `.bb-field-caption` such as "Location". */
export function axisInputs(container, caption) {
  const cap = [...container.querySelectorAll('.bb-field-caption')]
    .find((c) => c.textContent.trim() === caption);
  const row = cap?.nextElementSibling;
  return row ? [...row.querySelectorAll('input[type="number"]')] : [];
}

/** Opens a Collapsible that starts closed (or is closed by stored preference). */
export async function openSection(container, title) {
  const head = [...container.querySelectorAll('.bb-collapse__head')]
    .find((h) => h.textContent.trim() === title);
  if (!head) throw new Error(`Section not found: ${title}`);
  const body = head.parentElement.querySelector('.bb-collapse__body');
  if (!body) await click(head);
}
