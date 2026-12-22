/**
 * Session list of minimized floating windows.
 * Minimize hides the window and adds a chip here; restore or close removes it.
 * Nothing is persisted.
 */

const LISTENERS = new Set();

/** @type {{ id: string, title: string, kind: string | null, restore: () => void, close?: () => void, isAlive?: () => boolean }[]} */
let items = [];

function emit() {
  for (const listener of LISTENERS) listener();
}

function pruneDead() {
  const next = items.filter((item) => (typeof item.isAlive === 'function' ? item.isAlive() : true));
  if (next.length === items.length) return false;
  items = next;
  return true;
}

export function getMinimizedWindowTray() {
  return items;
}

export function subscribeMinimizedWindowTray(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function upsertMinimizedWindow(entry) {
  if (!entry?.id) return;
  const title = String(entry.title || 'Window').trim() || 'Window';
  const next = {
    id: entry.id,
    title,
    kind: typeof entry.kind === 'string' && entry.kind ? entry.kind : null,
    restore: typeof entry.restore === 'function' ? entry.restore : () => {},
    close: typeof entry.close === 'function' ? entry.close : null,
    isAlive: typeof entry.isAlive === 'function' ? entry.isAlive : null,
  };
  const index = items.findIndex((item) => item.id === next.id);
  if (index < 0) {
    items = [...items, next];
    emit();
    return;
  }
  const prev = items[index];
  items = items.map((item, i) => (i === index ? next : item));
  if (prev.title !== next.title || prev.kind !== next.kind) emit();
}

export function removeMinimizedWindow(id) {
  if (!id) return;
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return;
  items = next;
  emit();
}

export function restoreMinimizedWindow(id) {
  const item = items.find((entry) => entry.id === id);
  item?.restore?.();
}

export function closeMinimizedWindow(id) {
  const item = items.find((entry) => entry.id === id);
  if (!item) return;
  if (typeof item.close === 'function') item.close();
  else item.restore?.();
  removeMinimizedWindow(id);
}

export function pruneMinimizedWindowTray() {
  if (pruneDead()) emit();
}

/** Test helper. */
export function resetMinimizedWindowTray() {
  if (!items.length) return;
  items = [];
  emit();
}
