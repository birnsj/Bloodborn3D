import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

vi.mock('../dev/tripo/tripoCli.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    runTripo: vi.fn(async () => ({ code: 0, stdout: '{}', stderr: '', parsed: {} })),
    runTripoMakeDryRun: vi.fn(async () => ({
      args: [],
      code: 0,
      parsed: { generation_credits_estimate: 110, cost_notes: ['dry-run'] },
      stdout: '',
    })),
  };
});

import { buildTripoArgv } from '../dev/tripo/tripoCli.js';
import {
  approveAndGenerateTripo,
  createTripoEstimate,
  installTripoSeedJob,
  recoverLatestTripoJob,
  resetTripoEstimatesForTests,
  TRIPO_SEED_SOURCE_REL,
  TRIPO_SEED_STAGING_ID,
} from '../dev/tripo/tripoSession.js';
import { TripoCliError } from '../dev/tripo/tripoCli.js';

describe('Tripo spend gate', () => {
  beforeEach(() => {
    resetTripoEstimatesForTests();
  });

  it('builds a headless argv for text-to-3D', () => {
    expect(buildTripoArgv({
      mode: 'text-to-model',
      model: 'P2',
      prompt: 'stone crate',
      form: { texture: 'standard' },
    })).toEqual([
      'generate', 'text-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true', 'stone crate',
    ]);
  });

  it('does not send a pose field on image-to-model', () => {
    expect(buildTripoArgv({
      mode: 'image-to-model',
      model: 'P2',
      form: { texture: 'standard', asset_category: 'character', pose_mode: 't-pose' },
      inputPath: 'C:/ref.png',
    })).toEqual([
      'generate', 'image-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true', 'C:/ref.png',
    ]);
  });

  it('edits the reference into a T-pose before image-to-3D', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const original = runTripo.getMockImplementation();
    runTripo.mockImplementation(async (args) => {
      const outIndex = args.indexOf('-o');
      if (args.includes('image-to-image') && outIndex >= 0) {
        await fs.mkdir(args[outIndex + 1], { recursive: true });
        await fs.writeFile(path.join(args[outIndex + 1], 'pose.png'), 'png');
      }
      return { code: 0, stdout: '{}', stderr: '', parsed: {} };
    });
    try {
      const { estimate } = await createTripoEstimate({
        mode: 'image-to-model',
        model: 'P2',
        inputPath: 'C:/ref.png',
        form: {
          asset_category: 'character',
          pose_mode: 'tpose',
          include_objects: true,
          texture: 'standard',
        },
      });
      expect(estimate.imagePrep).toBe(true);
      expect(estimate.note).toMatch(/image edit/i);
      runTripo.mockClear();
      const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-pose-'));
      const result = await approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
        inputPath: 'C:/ref.png',
      });
      const calls = runTripo.mock.calls.map((call) => call[0]);
      expect(calls[0]).toEqual([
        'generate', 'image-to-image', '--json', '--yes', '--no-open', 'C:/ref.png',
        '-p', 'template=t_pose', '-o', path.join(stagingRoot, estimate.estimateId, 'prep'),
      ]);
      expect(calls[1][1]).toBe('image-to-model');
      expect(calls[1].some((arg) => String(arg).endsWith('pose.png'))).toBe(true);
      expect(calls[1]).not.toContain('pose=tpose');
      expect(result.ok).toBe(true);
    } finally {
      runTripo.mockImplementation(original);
    }
  });

  it('writes a job sidecar so the last Tripo generate is recovered', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const original = runTripo.getMockImplementation();
    runTripo.mockImplementation(async (args) => {
      const outIndex = args.indexOf('-o');
      if (outIndex >= 0 && args.includes('text-to-model')) {
        const outDir = args[outIndex + 1];
        await fs.mkdir(outDir, { recursive: true });
        await fs.writeFile(path.join(outDir, 'model.glb'), 'glb');
      }
      return { code: 0, stdout: '{}', stderr: '', parsed: {} };
    });
    try {
      const { estimate } = await createTripoEstimate({
        mode: 'text-to-model',
        model: 'P2',
        prompt: 'crate',
      });
      const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-recover-'));
      await approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
      });
      const recovered = await recoverLatestTripoJob({
        stagingRoot,
        projectRoot: REPO_ROOT,
      });
      expect(recovered.job?.phase).toBe('succeeded');
      expect(recovered.job?.seed).not.toBe(true);
      expect(recovered.job?.modelRelativePath).toMatch(/\.glb$/i);
      expect(recovered.job?.stagingId).toBe(estimate.estimateId);
    } finally {
      runTripo.mockImplementation(original);
    }
  });

  it('records the job before the paid call and keeps the output when the run fails', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const original = runTripo.getMockImplementation();
    const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-fail-'));
    const { estimate } = await createTripoEstimate({ mode: 'text-to-model', model: 'P2', prompt: 'crate' });
    const recordPath = path.join(stagingRoot, 'jobs', `${estimate.estimateId}.json`);
    let recordDuringRun = null;
    runTripo.mockImplementation(async () => {
      recordDuringRun = JSON.parse(await fs.readFile(recordPath, 'utf8'));
      throw new TripoCliError('TIMEOUT', 'Tripo CLI timed out', { stdout: 'task_id: abc123', stderr: '' });
    });
    try {
      await expect(approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
      })).rejects.toThrow(/Check your Tripo credits/);
      expect(recordDuringRun).toMatchObject({ phase: 'submitted', estimate: { spent: true, credits: 110 } });
      const record = JSON.parse(await fs.readFile(recordPath, 'utf8'));
      expect(record).toMatchObject({ phase: 'failed', output: 'task_id: abc123' });
      // A failed run must not replace the last good result.
      await expect(fs.access(path.join(stagingRoot, 'jobs', 'latest.json'))).rejects.toThrow();
    } finally {
      runTripo.mockImplementation(original);
      await fs.rm(stagingRoot, { recursive: true, force: true });
    }
  });

  it('sends nothing to Tripo when the job record cannot be written', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-norecord-'));
    const stagingRoot = path.join(dir, 'not-a-folder');
    await fs.writeFile(stagingRoot, 'a file where the staging folder should be');
    const { estimate } = await createTripoEstimate({ mode: 'text-to-model', model: 'P2', prompt: 'crate' });
    runTripo.mockClear();
    try {
      await expect(approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
      })).rejects.toMatchObject({ code: 'JOB_RECORD_FAILED' });
      expect(runTripo).not.toHaveBeenCalled();
      expect(estimate.spent).toBe(false);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('refuses a different reference than the one that was estimated', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const { estimate } = await createTripoEstimate({
      mode: 'image-to-model', model: 'P2', inputPath: 'C:/ref.png', form: { texture: 'standard' },
    });
    runTripo.mockClear();
    await expect(approveAndGenerateTripo({
      estimateId: estimate.estimateId, confirmSpend: true, inputPath: 'C:/other.png',
    })).rejects.toMatchObject({ code: 'ESTIMATE_MISMATCH' });
    expect(runTripo).not.toHaveBeenCalled();
    expect(estimate.spent).toBe(false);
  });

  it('normalizes a character GLB to Meshy human height after generate', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const { buildTestTriangleGlb, computeGlbAabbMeters, MESHY_HUMAN_HEIGHT_METERS } = await import(
      '../dev/mesh/glbPivot.js'
    );
    const original = runTripo.getMockImplementation();
    runTripo.mockImplementation(async (args) => {
      const outIndex = args.indexOf('-o');
      if (outIndex >= 0 && args.includes('text-to-model')) {
        const outDir = args[outIndex + 1];
        await fs.mkdir(outDir, { recursive: true });
        // ~0.5 m tall centered mesh — should force-scale to ~1.75 m for characters.
        const glb = buildTestTriangleGlb([
          -0.1, -0.25, -0.05,
          0.1, -0.25, -0.05,
          0, 0.25, 0.05,
        ]);
        await fs.writeFile(path.join(outDir, 'model.glb'), glb);
      }
      return { code: 0, stdout: '{}', stderr: '', parsed: {} };
    });
    try {
      const { estimate } = await createTripoEstimate({
        mode: 'text-to-model',
        model: 'P2',
        prompt: 'hero',
        form: { texture: 'standard', asset_category: 'character', pose_mode: 'tpose' },
      });
      const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-size-'));
      const result = await approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
      });
      expect(result.modelAbsolutePath).toMatch(/\.glb$/i);
      const buf = await fs.readFile(result.modelAbsolutePath);
      const aabb = computeGlbAabbMeters(buf);
      expect(aabb.min.y).toBeCloseTo(0, 3);
      expect(aabb.size.y).toBeCloseTo(MESHY_HUMAN_HEIGHT_METERS, 2);
    } finally {
      runTripo.mockImplementation(original);
    }
  });

  it('converts a quad FBX result to a triangulated GLB for import', async () => {
    const { runTripo } = await import('../dev/tripo/tripoCli.js');
    const original = runTripo.getMockImplementation();
    runTripo.mockImplementation(async (args) => {
      const outIndex = args.indexOf('-o');
      if (outIndex >= 0) {
        const outDir = args[outIndex + 1];
        await fs.mkdir(outDir, { recursive: true });
        if (args.includes('text-to-model')) {
          await fs.writeFile(path.join(outDir, 'model.fbx'), 'fbx');
        }
        if (args.includes('convert') && args.includes('GLTF')) {
          await fs.writeFile(path.join(outDir, 'model.glb'), 'glb');
        }
      }
      return { code: 0, stdout: '{}', stderr: '', parsed: {} };
    });
    try {
      const { estimate } = await createTripoEstimate({
        mode: 'text-to-model',
        model: 'P2',
        prompt: 'crate',
        form: { texture: 'standard', topology: 'quad' },
      });
      expect(estimate.glbConvert).toBe(true);
      expect(estimate.note).toMatch(/triangulated GLB/i);
      runTripo.mockClear();
      const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-quad-'));
      const result = await approveAndGenerateTripo({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        stagingRoot,
      });
      const calls = runTripo.mock.calls.map((call) => call[0]);
      expect(calls[0]).toContain('quad=true');
      expect(calls[1]).toEqual(expect.arrayContaining([
        'model', 'convert', '--format', 'GLTF',
      ]));
      expect(result.modelRelativePath).toMatch(/\.(glb|gltf)$/i);
    } finally {
      runTripo.mockImplementation(original);
    }
  });

  it('builds Auto-rig argv without generation model id', () => {
    expect(buildTripoArgv({
      mode: 'rig',
      model: 'P2',
      form: { rig_model: 'v3.0', rig_type: 'biped', rig_spec: 'tripo', out_format: 'glb' },
      inputPath: 'C:/mesh.glb',
    })).toEqual([
      'anim', 'rig', '--json', '--yes', '--no-open',
      '--model', 'v3.0', '--rig-type', 'biped', '--spec', 'tripo', '--out-format', 'glb',
      'C:/mesh.glb',
    ]);
  });

  it('seeds the tracked Tripo character when staging has no recoverable job', async () => {
    const seedSrc = path.join(REPO_ROOT, TRIPO_SEED_SOURCE_REL);
    await fs.access(seedSrc);
    const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-seed-'));
    const recovered = await recoverLatestTripoJob({ stagingRoot, projectRoot: REPO_ROOT });
    expect(recovered.job?.stagingId).toBe(TRIPO_SEED_STAGING_ID);
    expect(recovered.job?.seed).toBe(true);
    expect(recovered.job?.phase).toBe('succeeded');
    expect(recovered.job?.modelRelativePath).toMatch(/tripo-seed\/tripo-out\/model\.glb$/i);
    await fs.access(recovered.job.modelAbsolutePath);
    const again = await recoverLatestTripoJob({ stagingRoot, projectRoot: REPO_ROOT });
    expect(again.job?.stagingId).toBe(TRIPO_SEED_STAGING_ID);
    const installed = await installTripoSeedJob({ stagingRoot, projectRoot: REPO_ROOT });
    expect(installed?.stagingId).toBe(TRIPO_SEED_STAGING_ID);
  });

  it('honors latest.json pointing at the goblin seed over older generates (Discard)', async () => {
    const seedSrc = path.join(REPO_ROOT, TRIPO_SEED_SOURCE_REL);
    await fs.access(seedSrc);
    const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-seed-latest-'));
    const jobsDir = path.join(stagingRoot, 'jobs');
    await fs.mkdir(jobsDir, { recursive: true });
    await fs.writeFile(
      path.join(jobsDir, 'old-gen.json'),
      JSON.stringify({
        stagingId: 'old-gen',
        phase: 'succeeded',
        modelRelativePath: 'old-gen/tripo-out/model.glb',
        updatedAt: 2_000,
      }, null, 2),
      'utf8',
    );
    await fs.mkdir(path.join(stagingRoot, 'old-gen', 'tripo-out'), { recursive: true });
    await fs.copyFile(seedSrc, path.join(stagingRoot, 'old-gen', 'tripo-out', 'model.glb'));
    await installTripoSeedJob({ stagingRoot, projectRoot: REPO_ROOT });
    // installTripoSeedJob already points latest at seed; recover must keep it.
    const recovered = await recoverLatestTripoJob({ stagingRoot, projectRoot: REPO_ROOT });
    expect(recovered.job?.stagingId).toBe(TRIPO_SEED_STAGING_ID);
    expect(recovered.job?.seed).toBe(true);
  });

  it('refuses generate without confirmSpend and refuses a spent estimate', async () => {
    const { estimate } = await createTripoEstimate({ mode: 'text-to-model', model: 'P2', prompt: 'crate' });
    expect(estimate.credits).toBe(110);
    await expect(approveAndGenerateTripo({ estimateId: estimate.estimateId, confirmSpend: false }))
      .rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });

    const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-'));
    const first = await approveAndGenerateTripo({
      estimateId: estimate.estimateId,
      confirmSpend: true,
      stagingRoot,
    });
    expect(first.ok).toBe(true);
    await expect(approveAndGenerateTripo({
      estimateId: estimate.estimateId,
      confirmSpend: true,
      stagingRoot,
    })).rejects.toBeInstanceOf(TripoCliError);
    await expect(approveAndGenerateTripo({
      estimateId: estimate.estimateId,
      confirmSpend: true,
      stagingRoot,
    })).rejects.toMatchObject({ code: 'ALREADY_SPENT' });
  });
});
