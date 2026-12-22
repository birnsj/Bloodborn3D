/**
 * Debounced disk writes that are not allowed to fail quietly.
 *
 * Each channel holds the newest value until a write of it succeeds. A failed write is retried with
 * growing delays, shows up in failedDiskSaves() for the status bar, and counts as unsaved work.
 * Writes outlive the component that asked for them.
 */
import { registerUnsavedProbe } from './unsavedWork.js';

export const RETRY_DELAYS_MS = [2000, 5000, 15000, 30000];

/** id → { label, value, write, onSaved, version, savedVersion, failures, timer, running } */
const channels = new Map();
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeDiskSaves(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const isPending = (channel) => channel.version > channel.savedVersion;

export function hasPendingDiskSaves() {
  return [...channels.values()].some(isPending);
}

/** Labels of the channels whose last write failed and has not succeeded since. */
export function failedDiskSaves() {
  return [...channels.values()].filter((c) => c.failures > 0).map((c) => c.label);
}

function schedule(id, channel, delayMs) {
  clearTimeout(channel.timer);
  channel.timer = setTimeout(() => {
    channel.timer = null;
    void flushDiskSave(id);
  }, delayMs);
}

/**
 * @param {object} save
 * @param {string} save.id channel; a newer value replaces an unwritten older one
 * @param {string} save.label what the user calls it, for the status bar
 * @param {unknown} save.value
 * @param {(value: unknown) => Promise<unknown>} save.write must throw when the disk did not get it
 * @param {(result: unknown, info: { latest: boolean, value: unknown }) => void} [save.onSaved]
 * @param {number} [save.delayMs]
 */
export function queueDiskSave({ id, label, value, write, onSaved, delayMs = 200 }) {
  let channel = channels.get(id);
  if (!channel) {
    channel = { version: 0, savedVersion: 0, failures: 0, timer: null, running: null };
    channels.set(id, channel);
  }
  Object.assign(channel, { label, value, write, onSaved });
  channel.version += 1;
  schedule(id, channel, delayMs);
}

async function drain(id, channel) {
  // Loop so a value queued while the previous write was in flight goes out too.
  while (channels.get(id) === channel && isPending(channel)) {
    const { version, value, write, onSaved } = channel;
    let result;
    try {
      result = await write(value);
    } catch (err) {
      channel.failures += 1;
      console.warn(`${channel.label} was not saved:`, err);
      if (channels.get(id) === channel) {
        schedule(id, channel, RETRY_DELAYS_MS[Math.min(channel.failures, RETRY_DELAYS_MS.length) - 1]);
      }
      notify();
      return false;
    }
    const recovered = channel.failures > 0;
    channel.savedVersion = version;
    channel.failures = 0;
    onSaved?.(result, { latest: channel.version === version, value });
    if (recovered) notify();
  }
  return true;
}

/** Write now. Resolves false when the value is still not on disk. */
export function flushDiskSave(id) {
  const channel = channels.get(id);
  if (!channel) return Promise.resolve(true);
  clearTimeout(channel.timer);
  channel.timer = null;
  if (!channel.running) {
    channel.running = drain(id, channel).finally(() => { channel.running = null; });
  }
  return channel.running;
}

/** @param {(id: string) => boolean} [matches] */
export async function flushDiskSaves(matches = () => true) {
  const results = await Promise.all([...channels.keys()].filter(matches).map(flushDiskSave));
  return results.every(Boolean);
}

/** Forget a channel and its unwritten value (the thing it belonged to is gone). */
export function dropDiskSave(id) {
  const channel = channels.get(id);
  if (!channel) return;
  clearTimeout(channel.timer);
  channels.delete(id);
  notify();
}

export function resetDiskSavesForTests() {
  for (const channel of channels.values()) clearTimeout(channel.timer);
  channels.clear();
  notify();
}

registerUnsavedProbe(hasPendingDiskSaves);
