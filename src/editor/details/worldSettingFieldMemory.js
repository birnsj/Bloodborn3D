import { useSyncExternalStore } from 'react';

/** Session-only lock and last-value memory for World Settings sliders. Not saved in the level. */
const listeners = new Set();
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

export function worldSettingFieldKey(levelName, fieldKey) {
  return `${levelName || ''}::${fieldKey}`;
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
