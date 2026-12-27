import { createContext, createElement, useContext, useSyncExternalStore } from 'react';

/** Session-only lock and last-value memory for World Settings sliders. Not saved in the level. */
const listeners = new Set();
const FieldMemoryOwner = createContext('');
const locked = new Set();
const previous = new Map();
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return version;
}

/**
 * Names the object whose sliders sit below (an emitter, a material, a joint), so one object's Undo
 * value and Lock never reach another's. Scopes nest. Level World Settings have no owner.
 */
export function FieldMemoryScope({ owner, children }) {
  const outer = useContext(FieldMemoryOwner);
  return createElement(
    FieldMemoryOwner.Provider,
    { value: owner ? `${outer}${owner}::` : outer },
    children,
  );
}

export function useFieldMemoryOwner() {
  return useContext(FieldMemoryOwner);
}

export function worldSettingFieldKey(levelName, fieldKey, owner = '') {
  return `${levelName || ''}::${owner}${fieldKey}`;
}

/** Carries remembered Undo values over when an edit gives the object a new id (face material fork). */
export function moveWorldSettingValues(levelName, fromOwner, toOwner, fieldPrefix) {
  const from = worldSettingFieldKey(levelName, fieldPrefix, `${fromOwner}::`);
  const to = worldSettingFieldKey(levelName, fieldPrefix, `${toOwner}::`);
  for (const [key, value] of [...previous]) {
    if (!key.startsWith(from)) continue;
    previous.delete(key);
    previous.set(`${to}${key.slice(from.length)}`, value);
  }
  emit();
}

export function isWorldSettingLocked(key) {
  return locked.has(key);
}

export function setWorldSettingLocked(key, on) {
  if (on) locked.add(key);
  else locked.delete(key);
  emit();
}

export function rememberWorldSettingValue(key, value) {
  previous.set(key, value);
  emit();
}

export function previousWorldSettingValue(key) {
  return previous.has(key) ? previous.get(key) : undefined;
}

export function forgetWorldSettingValue(key) {
  previous.delete(key);
  emit();
}

/** Test helper: drop locks and remembered values. */
export function resetWorldSettingFieldMemory() {
  locked.clear();
  previous.clear();
  emit();
}

export function useWorldSettingFieldMemory() {
  useSyncExternalStore(subscribe, snapshot, snapshot);
}
