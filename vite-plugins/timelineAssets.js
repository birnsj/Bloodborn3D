/**
 * Saved Video Editor sequences, stored as `timeline` assets (Timelines/<id>.json).
 * Dev-only helpers used by the video tools API; the file is engine-neutral JSON validated by
 * `normalizeSequence` both when saved and when read back.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { assetPathInFolder } from '../src/assets/assetDiskLayout.js';
import { SequenceError, normalizeSequence, sequenceDuration } from '../src/core/videoSequence.js';
import {
  alignKindRootCase,
  mutateRegistry,
  readRegistry,
  resolveSafeAssetPath,
} from './assetFileApi.js';
import { atomicWriteJson } from './fsSafety.js';

export const TIMELINE_FOLDER = 'Timelines';

export function timelineRegistryMeta(seq) {
  let clips = 0;
  for (const track of seq.tracks) clips += track.clips.length;
  return {
    format: 'json',
    fps: seq.fps,
    width: seq.width,
    height: seq.height,
    durationFrames: sequenceDuration(seq),
    trackCount: seq.tracks.length,
    clipCount: clips,
  };
}

/** A SequenceError from validation is the caller's mistake (HTTP 400), not a server fault. */
function invalid(err) {
  if (err instanceof SequenceError) {
    return Object.assign(new Error(err.message), { code: 'INVALID_SEQUENCE' });
  }
  return err;
}

/** Create (no id) or overwrite (id of an existing timeline) a saved sequence. */
export async function saveTimelineAsset({ id = null, sequence }) {
  let seq;
  try {
    seq = normalizeSequence(sequence);
  } catch (err) {
    throw invalid(err);
  }
  const now = Date.now();
  if (id) {
    return mutateRegistry(async (registry) => {
      const entry = registry.assets.find((a) => a.id === id && a.kind === 'timeline');
      if (!entry) throw Object.assign(new Error('Timeline not found'), { code: 'NOT_FOUND' });
      await atomicWriteJson(resolveSafeAssetPath(entry.path), seq);
      entry.name = seq.name || entry.name;
      entry.updatedAt = now;
      entry.meta = { ...entry.meta, ...timelineRegistryMeta(seq) };
      return { ok: true, asset: entry, registry };
    });
  }
  const newId = `tl_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const relPath = alignKindRootCase(assetPathInFolder(TIMELINE_FOLDER, `${newId}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(resolveSafeAssetPath(alignKindRootCase(TIMELINE_FOLDER)), { recursive: true });
  await atomicWriteJson(full, seq);
  const entry = {
    id: newId,
    kind: 'timeline',
    name: seq.name,
    folder: TIMELINE_FOLDER,
    path: relPath,
    originalName: `${newId}.json`,
    tags: ['timeline'],
    meta: timelineRegistryMeta(seq),
    createdAt: now,
    updatedAt: now,
  };
  try {
    return await mutateRegistry(async (registry) => {
      registry.assets.push(entry);
      if (Array.isArray(registry.folders) && !registry.folders.includes(TIMELINE_FOLDER)) {
        registry.folders = [...registry.folders, TIMELINE_FOLDER];
      }
      return { ok: true, asset: entry, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/** Read a saved sequence back, validated. */
export async function readTimelineAsset(id) {
  const registry = await readRegistry();
  const asset = registry.assets.find((a) => a.id === id && a.kind === 'timeline');
  if (!asset) throw Object.assign(new Error('Timeline not found'), { code: 'NOT_FOUND' });
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(resolveSafeAssetPath(asset.path), 'utf8'));
  } catch {
    throw Object.assign(new Error('The timeline file is missing or unreadable'), { code: 'NOT_FOUND' });
  }
  try {
    return { ok: true, asset, sequence: normalizeSequence(raw) };
  } catch (err) {
    throw invalid(err);
  }
}