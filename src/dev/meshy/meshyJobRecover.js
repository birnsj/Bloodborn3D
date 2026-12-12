/**
 * Meshy job disk recovery: list sidecars, pick newest Results GLB, latest.json pointer.
 * Kept separate from meshySession so the session file stays under the size budget.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { defaultStagingRoot } from './meshyCli.js';

export function meshyJobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

/**
 * Write Tripo-style latest.json next to a job sidecar.
 * @param {string} stagingRoot
 * @param {{ jobId: string, updatedAt?: number }} job
 */
export async function writeMeshyLatestJobPointer(stagingRoot, job) {
  if (!job?.jobId) return;
  const dir = meshyJobsDir(stagingRoot);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'latest.json'),
    JSON.stringify({
      jobId: job.jobId,
      updatedAt: job.updatedAt || Date.now(),
    }, null, 2),
    'utf8',
  );
}

/**
 * Choose which disk job Meshy Connect should restore into Results.
 * Newest pending/running first; else newest succeeded GLB; else newest succeeded.
 * @param {Array<{ jobId?: string, phase?: string, updatedAt?: number, createdAt?: number, stagingGlbPath?: string|null }>} jobsList
 */
export function pickMeshyJobToRecover(jobsList) {
  const list = Array.isArray(jobsList) ? [...jobsList] : [];
  list.sort((a, b) => (Number(b.updatedAt) || Number(b.createdAt) || 0)
    - (Number(a.updatedAt) || Number(a.createdAt) || 0));
  const active = list.find((j) => j?.phase === 'pending' || j?.phase === 'running');
  if (active?.jobId) return active;
  const withGlb = list.find((j) => j?.phase === 'succeeded' && j?.stagingGlbPath);
  if (withGlb?.jobId) return withGlb;
  return list.find((j) => j?.phase === 'succeeded' && j?.jobId) || null;
}

/**
 * @param {{
 *   stagingRoot?: string,
 *   projectRoot?: string,
 *   registerJob?: (job: object) => void,
 * }} [opts]
 */
export async function recoverMeshyJobsFromDisk({
  stagingRoot,
  projectRoot,
  registerJob = null,
} = {}) {
  const staging = stagingRoot || defaultStagingRoot(projectRoot);
  const dir = meshyJobsDir(staging);
  let files = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    return { ok: true, recovered: 0, jobs: [], latestJobId: null };
  }

  let latestJobId = null;
  try {
    const latest = JSON.parse(await fs.readFile(path.join(dir, 'latest.json'), 'utf8'));
    latestJobId = latest?.jobId || null;
  } catch {
    /* optional pointer */
  }

  const recovered = [];
  for (const name of files) {
    if (!name.endsWith('.json') || name === 'latest.json') continue;
    try {
      const raw = await fs.readFile(path.join(dir, name), 'utf8');
      const job = JSON.parse(raw);
      if (job?.jobId) {
        registerJob?.(job);
        recovered.push({
          jobId: job.jobId,
          taskId: job.taskId || null,
          phase: job.phase,
          status: job.status || null,
          resource: job.resource || null,
          stagingGlbPath: job.stagingGlbPath || null,
          createdAt: job.createdAt || null,
          updatedAt: job.updatedAt || null,
        });
      }
    } catch {
      // skip corrupt
    }
  }

  recovered.sort((a, b) => (Number(b.updatedAt) || Number(b.createdAt) || 0)
    - (Number(a.updatedAt) || Number(a.createdAt) || 0));

  let preferred = null;
  if (latestJobId) {
    const pointed = recovered.find((j) => j.jobId === latestJobId) || null;
    if (pointed
      && (pointed.phase === 'pending'
        || pointed.phase === 'running'
        || (pointed.phase === 'succeeded' && pointed.stagingGlbPath))) {
      preferred = pointed;
    }
  }
  if (!preferred) preferred = pickMeshyJobToRecover(recovered);

  return {
    ok: true,
    recovered: recovered.length,
    jobs: recovered,
    latestJobId: preferred?.jobId || null,
  };
}
