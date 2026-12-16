/**
 * Meshy job disk recovery: list sidecars, pick newest Results GLB, latest.json pointer.
 * Kept separate from meshySession so the session file stays under the size budget.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { defaultStagingRoot } from './meshyCli.js';
import {
  copyTrackedSeedFile,
  MESHY_SEED_GLB_NAME,
  MESHY_SEED_JOB_ID,
  MESHY_SEED_THUMB_NAME,
  THREED_API_SEEDS_REPO_ROOT,
} from '../mesh/threeDApiSeeds.js';

export function meshyJobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

export { MESHY_SEED_JOB_ID };

/**
 * Copy the tracked goblin into Meshy staging when nothing has been generated yet.
 * No-op when the seed GLB is missing from the checkout.
 */
export async function installMeshySeedJob({
  stagingRoot,
  projectRoot = THREED_API_SEEDS_REPO_ROOT,
} = {}) {
  if (!stagingRoot) return null;
  const relModel = 'models/meshy-seed.glb';
  const destAbs = path.join(stagingRoot, relModel);
  const copied = await copyTrackedSeedFile({
    fileName: MESHY_SEED_GLB_NAME,
    destAbs,
    projectRoot,
  });
  if (!copied) return null;

  let thumbRel = null;
  const thumbCopied = await copyTrackedSeedFile({
    fileName: MESHY_SEED_THUMB_NAME,
    destAbs: path.join(stagingRoot, 'thumbs', 'meshy-seed.png'),
    projectRoot,
  });
  if (thumbCopied) thumbRel = 'thumbs/meshy-seed.png';

  const now = Date.now();
  const job = {
    jobId: MESHY_SEED_JOB_ID,
    taskId: null,
    resource: 'image-to-3d',
    phase: 'succeeded',
    status: 'SUCCEEDED',
    progress: 100,
    settings: {
      model_type: 'standard',
      ai_model: 'meshy-7.1',
      target_polycount: 10000,
      topology: 'quad',
      should_texture: true,
      enable_pbr: true,
      texture_resolution: '2k',
      asset_category: 'character',
      include_objects: false,
      pose_mode: 't-pose',
    },
    creditsEstimated: 0,
    creditsConsumed: 0,
    stagingGlbPath: relModel,
    stagingThumbPath: thumbRel,
    seed: true,
    provenance: {
      title: 'Repo seed — Meshy goblin',
      source: 'fixture',
    },
    importedAssetId: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  const dir = meshyJobsDir(stagingRoot);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, `${MESHY_SEED_JOB_ID}.json`),
    JSON.stringify(job, null, 2),
    'utf8',
  );
  await writeMeshyLatestJobPointer(stagingRoot, job);
  return job;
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

  const isSeedJob = (job) => job?.jobId === MESHY_SEED_JOB_ID || job?.seed === true;

  const toSeedSummary = (seeded) => ({
    jobId: seeded.jobId,
    taskId: seeded.taskId || null,
    phase: seeded.phase,
    status: seeded.status || null,
    resource: seeded.resource || null,
    stagingGlbPath: seeded.stagingGlbPath || null,
    createdAt: seeded.createdAt || null,
    updatedAt: seeded.updatedAt || null,
    seed: true,
  });

  const ensureSeedPreferred = async () => {
    const seeded = await installMeshySeedJob({
      stagingRoot: staging,
      projectRoot: projectRoot || THREED_API_SEEDS_REPO_ROOT,
    });
    if (!seeded) return null;
    registerJob?.(seeded);
    const seedSummary = toSeedSummary(seeded);
    const existingIdx = recovered.findIndex((j) => j.jobId === seeded.jobId);
    if (existingIdx >= 0) recovered[existingIdx] = seedSummary;
    else recovered.push(seedSummary);
    return seedSummary;
  };

  // Goblin is the empty-state default. Prefer in-flight / real generates when
  // latest points at them; when latest explicitly points at the seed (Discard
  // Result), honor that even if older generates remain on disk.
  let preferred = null;
  if (latestJobId === MESHY_SEED_JOB_ID) {
    preferred = await ensureSeedPreferred();
  } else if (latestJobId) {
    const pointed = recovered.find((j) => j.jobId === latestJobId) || null;
    if (pointed
      && (pointed.phase === 'pending'
        || pointed.phase === 'running'
        || (pointed.phase === 'succeeded' && pointed.stagingGlbPath && !isSeedJob(pointed)))) {
      preferred = pointed;
    }
  }
  if (!preferred) {
    const generated = recovered.filter((j) => !isSeedJob(j));
    preferred = pickMeshyJobToRecover(generated);
  }

  if (!preferred) {
    preferred = await ensureSeedPreferred();
  }

  return {
    ok: true,
    recovered: recovered.length,
    jobs: recovered,
    latestJobId: preferred?.jobId || null,
  };
}
