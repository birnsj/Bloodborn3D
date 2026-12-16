import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearMeshySessionState } from '../dev/meshy/meshySession.js';
import {
  MESHY_SEED_JOB_ID,
  pickMeshyJobToRecover,
  recoverMeshyJobsFromDisk,
} from '../dev/meshy/meshyJobRecover.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const staging = path.join(rootDir, '.meshy-staging', 'recover-test-fixture');

function writeJob(name, job) {
  writeFileSync(path.join(staging, 'jobs', name), JSON.stringify(job, null, 2), 'utf8');
}

describe('meshyJobRecover', () => {
  beforeEach(() => {
    clearMeshySessionState();
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(path.join(staging, 'jobs'), { recursive: true });
  });

  afterEach(() => {
    clearMeshySessionState();
    rmSync(staging, { recursive: true, force: true });
  });

  it('picks newest succeeded GLB over older succeeded jobs', () => {
    const picked = pickMeshyJobToRecover([
      {
        jobId: 'old',
        phase: 'succeeded',
        stagingGlbPath: 'models/old.glb',
        updatedAt: 100,
      },
      {
        jobId: 'new',
        phase: 'succeeded',
        stagingGlbPath: 'models/new.glb',
        updatedAt: 200,
      },
      {
        jobId: 'mid',
        phase: 'succeeded',
        stagingGlbPath: 'models/mid.glb',
        updatedAt: 150,
      },
    ]);
    expect(picked.jobId).toBe('new');
  });

  it('prefers in-progress over a newer succeeded sibling', () => {
    const picked = pickMeshyJobToRecover([
      { jobId: 'done', phase: 'succeeded', stagingGlbPath: 'a.glb', updatedAt: 300 },
      { jobId: 'run', phase: 'running', updatedAt: 100 },
    ]);
    expect(picked.jobId).toBe('run');
  });

  it('recoverMeshyJobsFromDisk prefers the newest generate over the goblin seed', async () => {
    writeJob('old.json', {
      jobId: 'msj_old',
      phase: 'succeeded',
      stagingGlbPath: 'models/old.glb',
      updatedAt: 1_000,
      createdAt: 1_000,
    });
    writeJob('new.json', {
      jobId: 'msj_new',
      phase: 'succeeded',
      stagingGlbPath: 'models/new.glb',
      updatedAt: 2_000,
      createdAt: 2_000,
    });
    writeJob('ambiguous.json', {
      jobId: 'ambiguous_x',
      phase: 'ambiguous',
      updatedAt: 9_000,
    });

    const listed = await recoverMeshyJobsFromDisk({
      stagingRoot: staging,
      projectRoot: rootDir,
    });
    expect(listed.ok).toBe(true);
    expect(listed.latestJobId).toBe('msj_new');
  });

  it('honors latest.json for a generated job over the goblin seed', async () => {
    writeJob('old.json', {
      jobId: 'msj_old',
      phase: 'succeeded',
      stagingGlbPath: 'models/old.glb',
      updatedAt: 1_000,
    });
    writeJob('new.json', {
      jobId: 'msj_new',
      phase: 'succeeded',
      stagingGlbPath: 'models/new.glb',
      updatedAt: 2_000,
    });
    writeFileSync(
      path.join(staging, 'jobs', 'latest.json'),
      JSON.stringify({ jobId: 'msj_old', updatedAt: 3_000 }, null, 2),
      'utf8',
    );

    const listed = await recoverMeshyJobsFromDisk({
      stagingRoot: staging,
      projectRoot: rootDir,
    });
    expect(listed.latestJobId).toBe('msj_old');
  });

  it('still prefers an in-progress job over the goblin seed', async () => {
    writeJob('run.json', {
      jobId: 'msj_run',
      phase: 'running',
      updatedAt: 1_000,
    });
    writeFileSync(
      path.join(staging, 'jobs', 'latest.json'),
      JSON.stringify({ jobId: 'msj_run', updatedAt: 3_000 }, null, 2),
      'utf8',
    );

    const listed = await recoverMeshyJobsFromDisk({
      stagingRoot: staging,
      projectRoot: rootDir,
    });
    expect(listed.latestJobId).toBe('msj_run');
  });

  it('seeds the tracked goblin when staging has no generate yet', async () => {
    const listed = await recoverMeshyJobsFromDisk({
      stagingRoot: staging,
      projectRoot: rootDir,
    });
    expect(listed.latestJobId).toBe(MESHY_SEED_JOB_ID);
    expect(listed.jobs.some((j) => j.jobId === MESHY_SEED_JOB_ID && j.stagingGlbPath)).toBe(true);
  });

  it('honors latest.json pointing at the goblin seed over older generates (Discard)', async () => {
    writeJob('old.json', {
      jobId: 'msj_old',
      phase: 'succeeded',
      stagingGlbPath: 'models/old.glb',
      updatedAt: 1_000,
    });
    writeJob('new.json', {
      jobId: 'msj_new',
      phase: 'succeeded',
      stagingGlbPath: 'models/new.glb',
      updatedAt: 2_000,
    });
    writeFileSync(
      path.join(staging, 'jobs', 'latest.json'),
      JSON.stringify({ jobId: MESHY_SEED_JOB_ID, updatedAt: 9_000 }, null, 2),
      'utf8',
    );

    const listed = await recoverMeshyJobsFromDisk({
      stagingRoot: staging,
      projectRoot: rootDir,
    });
    expect(listed.latestJobId).toBe(MESHY_SEED_JOB_ID);
  });
});
