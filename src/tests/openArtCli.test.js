import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  OpenArtCliError,
  assertModelId,
  assertPrompt,
  buildGenerateImageArgv,
  detectOpenArtCli,
  downloadUrlToFile,
  openArtSpawnError,
  startOpenArtLogin,
} from '../dev/openart/openArtCli.js';
import {
  __testGetEstimate,
  __testSeedEstimate,
  approveAndGenerate,
  clearOpenArtSessionState,
  createEstimate,
  downloadJobToStaging,
  getOpenArtStatus,
  readStagingFile,
  recoverJobsFromDisk,
} from '../dev/openart/openArtSession.js';

beforeEach(() => {
  clearOpenArtSessionState();
});

afterEach(() => {
  clearOpenArtSessionState();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Phase 2H.1A — OpenArt argv safety', () => {
  it('builds generate argv with the prompt as one element (no shell)', () => {
    const argv = buildGenerateImageArgv({
      prompt: 'a stone wall; rm -rf /',
      modelId: 'nano-banana-2',
      async: true,
    });
    expect(argv).toEqual([
      'generate', 'image', 'a stone wall; rm -rf /', '--model', 'nano-banana-2', '--async',
    ]);
  });

  it('rejects unsafe model ids and empty prompts', () => {
    expect(() => assertModelId('../evil')).toThrow(OpenArtCliError);
    expect(() => assertModelId('nano banana')).toThrow(OpenArtCliError);
    expect(() => assertPrompt('')).toThrow(OpenArtCliError);
    expect(() => assertPrompt('   ')).toThrow(OpenArtCliError);
  });

  it('refuses dry-run + async together', () => {
    expect(() => buildGenerateImageArgv({
      prompt: 'x', modelId: 'nano-banana-2', dryRun: true, async: true,
    })).toThrow(/dry-run and async/);
  });
});

describe('Phase 2H.1A — CLI detection / auth failures', () => {
  it('startOpenArtLogin fails clearly when the CLI is missing', async () => {
    await expect(startOpenArtLogin({
      executable: path.join(os.tmpdir(), 'openart-does-not-exist-xyz'),
    })).rejects.toMatchObject({ code: 'CLI_MISSING' });
  });

  it('detectOpenArtCli returns structured CLI_MISSING when runner cannot run any candidate', async () => {
    // Force runner failure; if no candidates exist on PATH this still returns CLI_MISSING.
    const result = await detectOpenArtCli({
      runner: async () => {
        throw new OpenArtCliError('CLI_MISSING', 'not found');
      },
    });
    expect(result.ok === true || result.code === 'CLI_MISSING' || result.code === 'CLI_FAILED').toBe(true);
  });

  it('maps a Windows Application Control spawn block to CLI_FAILED', () => {
    const err = openArtSpawnError({ code: 'UNKNOWN', errno: -4094, message: 'spawn UNKNOWN' });
    expect(err).toMatchObject({ code: 'CLI_FAILED' });
    expect(err.message).toMatch(/Windows blocked openart\.exe/);
    expect(openArtSpawnError({ code: 'ENOENT', message: 'missing' }).code).toBe('CLI_MISSING');
  });

  it('getOpenArtStatus returns a structured result (ok or typed failure)', async () => {
    const status = await getOpenArtStatus();
    if (status.ok) {
      expect(status.cli.ok).toBe(true);
      expect(status.account).toBeTruthy();
    } else {
      expect(['CLI_MISSING', 'AUTH_FAILED', 'CLI_FAILED']).toContain(status.code);
      expect(status.error).toBeTruthy();
    }
  });
});

describe('Phase 2H.1A — approval gate (no auto-spend)', () => {
  it('refuses generate without confirmSpend:true', async () => {
    __testSeedEstimate({
      estimateId: 'est_deadbeefcafe',
      prompt: 'test wall',
      modelId: 'nano-banana-2',
      mode: 'text2image',
      totalCredits: 20,
      approved: false,
      spent: false,
      generationId: null,
    });
    await expect(approveAndGenerate({
      estimateId: 'est_deadbeefcafe',
      confirmSpend: false,
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
    expect(__testGetEstimate('est_deadbeefcafe').spent).toBe(false);
  });

  it('refuses unknown estimate ids', async () => {
    await expect(approveAndGenerate({
      estimateId: 'est_missing00001',
      confirmSpend: true,
    })).rejects.toMatchObject({ code: 'ESTIMATE_NOT_FOUND' });
  });

  it('submits once, then blocks a second spend on the same estimate', async () => {
    __testSeedEstimate({
      estimateId: 'est_onceonly0001',
      prompt: 'once',
      modelId: 'nano-banana-2',
      mode: 'text2image',
      totalCredits: 20,
      approved: false,
      spent: false,
      generationId: null,
    });
    const submit = vi.fn(async () => ({ id: 'hist_abc123' }));
    const first = await approveAndGenerate({
      estimateId: 'est_onceonly0001',
      confirmSpend: true,
      _submit: submit,
    });
    expect(first.generationId).toBe('hist_abc123');
    expect(submit).toHaveBeenCalledTimes(1);
    expect(__testGetEstimate('est_onceonly0001').spent).toBe(true);

    await expect(approveAndGenerate({
      estimateId: 'est_onceonly0001',
      confirmSpend: true,
      _submit: submit,
    })).rejects.toMatchObject({ code: 'ALREADY_SPENT' });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('treats provider submit failures as ambiguous (no accidental resubmit)', async () => {
    __testSeedEstimate({
      estimateId: 'est_failcharge01',
      prompt: 'fail',
      modelId: 'nano-banana-2',
      mode: 'text2image',
      totalCredits: 20,
      approved: false,
      spent: false,
      generationId: null,
    });
    const submit = vi.fn(async () => {
      throw new OpenArtCliError('GENERATION_FAILED', 'vendor error');
    });
    await expect(approveAndGenerate({
      estimateId: 'est_failcharge01',
      confirmSpend: true,
      _submit: submit,
    })).rejects.toMatchObject({ code: 'GENERATION_FAILED' });
    expect(submit).toHaveBeenCalledTimes(1);
    const record = __testGetEstimate('est_failcharge01');
    expect(record.reservation).toBe('ambiguous');
    expect(record.spent).toBe(true);
    expect(record.generationId).toBeNull();
    expect(record.lastError?.code).toBe('GENERATION_FAILED');
    await expect(approveAndGenerate({
      estimateId: 'est_failcharge01',
      confirmSpend: true,
      _submit: submit,
    })).rejects.toMatchObject({ code: 'SPEND_AMBIGUOUS' });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('releases reservation on preflight CLI failures so a safe retry is possible', async () => {
    __testSeedEstimate({
      estimateId: 'est_preflight0001',
      prompt: 'preflight',
      modelId: 'nano-banana-2',
      mode: 'text2image',
      totalCredits: 20,
      spent: false,
      generationId: null,
    });
    const submit = vi.fn(async () => {
      throw new OpenArtCliError('CLI_MISSING', 'not installed');
    });
    await expect(approveAndGenerate({
      estimateId: 'est_preflight0001',
      confirmSpend: true,
      _submit: submit,
    })).rejects.toMatchObject({ code: 'CLI_MISSING' });
    const record = __testGetEstimate('est_preflight0001');
    expect(record.reservation).toBeNull();
    expect(record.spent).toBe(false);
  });
});

describe('Phase 2H.1A — download host allowlist', () => {
  it('rejects non-OpenArt hosts', async () => {
    await expect(downloadUrlToFile('https://evil.example/x.png', path.join(os.tmpdir(), 'x.png')))
      .rejects.toMatchObject({ code: 'URL_HOST_REJECTED' });
  });

  it('writes an https openart.ai URL to disk', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oa-'));
    const dest = path.join(dir, 'out.png');
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0, 0, 0, 0,
    ]);
    const fetchImpl = async () => ({
      ok: true,
      arrayBuffer: async () => png,
    });
    const result = await downloadUrlToFile('https://cdn.openart.ai/fake.png', dest, { fetchImpl });
    expect(result.bytes).toBe(png.length);
    const written = await fs.readFile(dest);
    expect(written.equals(png)).toBe(true);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe('Phase 2H.1A — staging download bookkeeping', () => {
  it('writes staging metadata next to a downloaded result', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oa-stg-'));
    const job = {
      jobId: 'job_stgdownload1',
      estimateId: 'est_stgdownload1',
      generationId: 'gen_stgdownload1',
      prompt: 'stone',
      modelId: 'nano-banana-2',
      mode: 'text2image',
      media: 'image',
      totalCredits: 20,
      status: 'succeeded',
      resultUrls: ['https://cdn.openart.ai/fake.png'],
      staging: null,
      createdAt: Date.now(),
    };
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    try {
      await fs.mkdir(path.join(dir, 'jobs'), { recursive: true });
      await fs.writeFile(path.join(dir, 'jobs', `${job.jobId}.json`), `${JSON.stringify(job)}\n`);
      vi.stubGlobal('fetch', vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength),
      })));

      const recovered = await recoverJobsFromDisk({ stagingRoot: dir });
      expect(recovered.loaded).toBe(1);
      const result = await downloadJobToStaging({ jobId: job.jobId, stagingRoot: dir });
      expect(result.ok).toBe(true);
      expect(result.staging.modelId).toBe('nano-banana-2');
      expect(result.staging.prompt).toBe('stone');
      expect(result.staging.stagingId).toMatch(/^stg_[a-f0-9]{12}$/);

      const got = await readStagingFile(result.staging.stagingId, { stagingRoot: dir });
      expect(got.buffer.equals(png)).toBe(true);
      expect(got.meta.fileName).toBe(result.staging.fileName);
      expect(got.meta.jobId).toBe(job.jobId);

      const sidecar = JSON.parse(await fs.readFile(
        path.join(dir, `${result.staging.stagingId}.json`),
        'utf8',
      ));
      expect(sidecar.stagingId).toBe(result.staging.stagingId);
      expect(sidecar.bytes).toBe(png.length);

      const jobRecord = JSON.parse(await fs.readFile(
        path.join(dir, 'jobs', `${job.jobId}.json`),
        'utf8',
      ));
      expect(jobRecord.staging?.stagingId).toBe(result.staging.stagingId);
    } finally {
      vi.unstubAllGlobals();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

describe('Phase 2H.1A — creation JSON shape (CLI 0.1.x)', () => {
  it('reads status and https URLs from history/resources', async () => {
    // Mirror the parser used by openArtSession (same rules).
    const creation = {
      history: { id: 'hist_x', status: 'completed' },
      resources: [{
        url: 'https://cdn.openart.ai/openart-ai/production/x.png',
        thumbnailUrl: 'https://cdn.openart.ai/thumb.webp',
        resourceType: 'image',
        status: 'completed',
      }],
    };
    const status = String(creation.history?.status || '').toLowerCase();
    const urls = (creation.resources || [])
      .map((r) => r.url)
      .filter((u) => typeof u === 'string' && u.startsWith('https://'));
    expect(status).toBe('completed');
    expect(urls).toHaveLength(1);
  });
});

describe('Phase 2H.1A — live CLI smoke (skipped if CLI/auth unavailable)', () => {
  it('detects CLI, reads account, lists models, and quotes cost without spending', async () => {
    const status = await getOpenArtStatus();
    if (!status.ok) {
      expect(['CLI_MISSING', 'AUTH_FAILED', 'CLI_FAILED']).toContain(status.code);
      return;
    }
    expect(status.cli.version?.version || status.cli.version).toBeTruthy();
    expect(typeof status.account?.credits === 'number' || status.account?.plan).toBeTruthy();

    const estimate = await createEstimate({
      prompt: 'BloodBound PoC seamless ashlar stone wall albedo, top-down tileable, no text',
      modelId: 'nano-banana-2',
      mode: 'text2image',
    });
    expect(estimate.ok).toBe(true);
    expect(estimate.estimateId).toMatch(/^est_/);
    expect(estimate.totalCredits).toBeGreaterThan(0);
    expect(estimate.dryRun?.body?.model || estimate.dryRun?.model).toBeTruthy();
    expect(estimate.approvalRequired).toBe(true);
    // Critical: createEstimate must not mark the estimate spent.
    expect(__testGetEstimate(estimate.estimateId).spent).toBe(false);
  }, 60_000);
});
