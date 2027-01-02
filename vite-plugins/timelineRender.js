/**
 * Dev-only timeline render jobs: turn a saved Video Editor sequence into an mp4 with the local
 * ffmpeg and import it as a new Videos/ asset. One job runs at a time; the client polls it.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { VideoEditError } from '../src/providers/video/ffmpegArgs.js';
import { probeFile, runFfmpegWithProgress } from '../src/dev/video/ffmpegRunner.js';
import { buildTimelineRenderArgv } from '../src/dev/video/ffmpegTimelineArgs.js';
import { SequenceError, normalizeSequence, sequenceAssetIds } from '../src/core/videoSequence.js';
import { importVideoBuffer, readRegistry, resolveSafeAssetPath } from './assetFileApi.js';

const jobs = new Map();
const MAX_KEPT_JOBS = 8;

function publicJob(job) {
  return {
    id: job.id,
    state: job.state,
    progress: job.progress,
    durationSec: job.durationSec,
    error: job.error || null,
    code: job.code || null,
    asset: job.asset || null,
    startedAt: job.startedAt,
  };
}

function pruneJobs() {
  const finished = [...jobs.values()].filter((j) => j.state !== 'running');
  while (jobs.size > MAX_KEPT_JOBS && finished.length) jobs.delete(finished.shift().id);
}

/** Find each used file, check it still exists, and learn whether it has an audio stream. */
async function resolveUsedAssets(seq) {
  const registry = await readRegistry();
  const assets = {};
  for (const id of sequenceAssetIds(seq)) {
    const entry = registry.assets.find((a) => a.id === id);
    if (!entry || !entry.path || (entry.kind !== 'video' && entry.kind !== 'audio')) {
      throw new VideoEditError('INVALID_ASSET', `A clip uses an asset that no longer exists (${id}). Remove it from the timeline.`);
    }
    const abs = resolveSafeAssetPath(entry.path);
    try {
      await fs.access(abs);
    } catch {
      throw new VideoEditError('INVALID_ASSET', `The file for "${entry.name || id}" is missing on disk`);
    }
    const probe = await probeFile(abs, { requireVideo: entry.kind === 'video' });
    assets[id] = { path: abs, hasAudio: probe.hasAudio !== false };
  }
  return assets;
}

/** A running render still has its mp4 to add to the project. */
export function isTimelineRenderRunning() {
  return [...jobs.values()].some((j) => j.state === 'running');
}

/** Validate, then start rendering in the background. Throws before a job exists if it cannot render. */
export async function startTimelineRender({ sequence }) {
  if (isTimelineRenderRunning()) {
    throw Object.assign(new Error('Another render is already running'), { code: 'RENDER_BUSY' });
  }
  let seq;
  try {
    seq = normalizeSequence(sequence);
  } catch (err) {
    if (err instanceof SequenceError) throw Object.assign(new Error(err.message), { code: 'INVALID_SEQUENCE' });
    throw err;
  }
  const assets = await resolveUsedAssets(seq);
  const id = `render_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const outputPath = path.join(os.tmpdir(), `bloodbound-${id}.mp4`);
  const plan = buildTimelineRenderArgv(seq, { assets, outputPath });

  const controller = new AbortController();
  const job = {
    id,
    state: 'running',
    progress: 0,
    durationSec: plan.durationSec,
    startedAt: Date.now(),
    controller,
  };
  jobs.set(id, job);
  pruneJobs();

  (async () => {
    try {
      await runFfmpegWithProgress(plan.argv, {
        signal: controller.signal,
        onProgress: (seconds) => {
          job.progress = Math.min(0.99, Math.max(0, seconds / plan.durationSec));
        },
      });
      const buffer = await fs.readFile(outputPath);
      const imported = await importVideoBuffer(buffer, {
        originalName: `${String(seq.name || 'sequence').replace(/[^\w .-]+/g, '_')}.mp4`,
        name: `${seq.name || 'Sequence'} (render)`,
        tags: ['timeline-render'],
        meta: {
          source: 'timeline',
          sequenceId: seq.id,
          durationSec: plan.durationSec,
          width: plan.width,
          height: plan.height,
          fps: plan.fps,
        },
      });
      job.asset = imported.asset;
      job.progress = 1;
      job.state = 'done';
    } catch (err) {
      job.state = err?.code === 'CANCELLED' ? 'cancelled' : 'error';
      job.error = String(err?.message || err);
      job.code = err?.code || null;
    } finally {
      try { await fs.unlink(outputPath); } catch { /* already gone */ }
    }
  })();

  return publicJob(job);
}

export function getTimelineRender(id) {
  const job = jobs.get(String(id || ''));
  if (!job) throw Object.assign(new Error('Render job not found'), { code: 'NOT_FOUND' });
  return publicJob(job);
}

export function cancelTimelineRender(id) {
  const job = jobs.get(String(id || ''));
  if (!job) throw Object.assign(new Error('Render job not found'), { code: 'NOT_FOUND' });
  if (job.state === 'running') job.controller.abort();
  return publicJob(job);
}
