import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  resetTripoEstimatesForTests,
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

  it('passes character pose as a Tripo API param', () => {
    expect(buildTripoArgv({
      mode: 'image-to-model',
      model: 'P2',
      form: { texture: 'standard', asset_category: 'character', pose_mode: 't-pose' },
      inputPath: 'C:/ref.png',
    })).toEqual([
      'generate', 'image-to-model', '--json', '--yes', '--no-open', '--model', 'P2',
      '-p', 'pbr=true', '-p', 'pose=tpose', 'C:/ref.png',
    ]);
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
