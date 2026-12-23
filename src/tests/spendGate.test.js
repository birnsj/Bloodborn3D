import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Every provider is faked: nothing in this file can reach a paid service.
vi.mock('../dev/elevenlabs/elevenLabsCli.js', async (importOriginal) => ({
  ...(await importOriginal()),
  detectElevenLabsCli: vi.fn(async () => ({ ok: true, executable: 'fake-elevenlabs' })),
  runElevenLabs: vi.fn(),
}));
vi.mock('../dev/tripoMcp/tripoMcpClient.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createTripoMcpSdkClient: vi.fn(() => ({ connect: vi.fn(async () => {}) })),
  createTripoMcpTransport: vi.fn(() => ({})),
  listTripoMcpToolNames: vi.fn(async () => []),
  callTripoMcpTool: vi.fn(),
}));

import { claimSpend, requestNeverLeft } from '../dev/spend/spendGate.js';
import { jobRecordPath, readJobRecord, writeJobRecord } from '../dev/spend/jobRecords.js';
import { ElevenLabsCliError, runElevenLabs } from '../dev/elevenlabs/elevenLabsCli.js';
import {
  approveAndGenerateElevenLabs,
  clearElevenLabsSessionState,
  createElevenLabsEstimate,
} from '../dev/elevenlabs/elevenLabsSession.js';
import { callTripoMcpTool, createTripoMcpSdkClient } from '../dev/tripoMcp/tripoMcpClient.js';
import {
  approveAndGenerateTripoMcp,
  clearTripoMcpSessionState,
  createTripoMcpEstimate,
} from '../dev/tripoMcp/tripoMcpSession.js';

const createError = (code, message) => Object.assign(new Error(message), { code });

function gate(record = {}) {
  const estimates = new Map([['e1', { createdAt: Date.now(), spent: false, ...record }]]);
  const claim = (extra = {}) => claimSpend({
    estimates, estimateId: 'e1', confirmSpend: true, createError, ...extra,
  });
  return { estimates, claim };
}

function codeOf(fn) {
  try { fn(); } catch (err) { return err.code; }
  return null;
}

async function tempDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'bb-spend-'));
}

async function onlyJobRecord(stagingRoot) {
  const names = (await fs.readdir(path.join(stagingRoot, 'jobs'))).filter((n) => n !== 'latest.json');
  expect(names).toHaveLength(1);
  return JSON.parse(await fs.readFile(path.join(stagingRoot, 'jobs', names[0]), 'utf8'));
}

describe('spend gate', () => {
  it('needs confirmSpend to be exactly true and a known estimate', () => {
    const { claim } = gate();
    expect(codeOf(() => claim({ confirmSpend: 'yes' }))).toBe('APPROVAL_REQUIRED');
    expect(codeOf(() => claim({ estimateId: 'other' }))).toBe('ESTIMATE_NOT_FOUND');
    expect(codeOf(() => claim({ accepts: () => false }))).toBe('ESTIMATE_NOT_FOUND');
  });

  it('reserves on claim, so a second request is refused while the first is still running', () => {
    const { claim } = gate();
    claim();
    expect(codeOf(claim)).toBe('SPEND_RESERVED');
  });

  it('can be used again only when nothing was sent', async () => {
    const { claim } = gate();
    claim().release();
    await expect(claim().preflight(async () => { throw createError('NOPE', 'no key'); }))
      .rejects.toMatchObject({ code: 'NOPE' });
    expect(codeOf(claim)).toBeNull();
  });

  it('is used up after the provider answers or after a failure that may have been charged', () => {
    const done = gate();
    const first = done.claim();
    first.send();
    first.confirm();
    expect(codeOf(done.claim)).toBe('ALREADY_SPENT');

    const failed = gate();
    const second = failed.claim();
    second.send();
    second.ambiguous(createError('TIMEOUT', 'timed out'));
    expect(codeOf(failed.claim)).toBe('SPEND_AMBIGUOUS');
    expect(second.record.lastError).toMatchObject({ code: 'TIMEOUT' });
  });

  it('expires an estimate past its time limit and uses the provider error codes', () => {
    const old = gate({ createdAt: Date.now() - 5000 });
    expect(codeOf(() => old.claim({ ttlMs: 1000 }))).toBe('ESTIMATE_EXPIRED');
    expect(old.estimates.has('e1')).toBe(false);
    expect(codeOf(() => old.claim({ codes: { ESTIMATE_NOT_FOUND: 'NO_ESTIMATE' } }))).toBe('NO_ESTIMATE');
  });

  it('treats only never-connected failures as certainly unsent', () => {
    expect(requestNeverLeft({ cause: { code: 'ENOTFOUND' } })).toBe(true);
    expect(requestNeverLeft({ code: 'ECONNREFUSED' })).toBe(true);
    expect(requestNeverLeft({ cause: { code: 'ECONNRESET' } })).toBe(false);
    expect(requestNeverLeft(new Error('offline'))).toBe(false);
  });

  it('writes job records inside the staging jobs folder only', async () => {
    const root = await tempDir();
    await writeJobRecord(root, 'job_1', { phase: 'submitted' });
    expect(await readJobRecord(root, 'job_1')).toEqual({ phase: 'submitted' });
    expect(await readJobRecord(root, 'missing')).toBeNull();
    for (const id of ['../escape', '..', 'a/b', 'a\\b', '']) {
      expect(codeOf(() => jobRecordPath(root, id))).toBe('INVALID_JOB_ID');
    }
    await fs.rm(root, { recursive: true, force: true });
  });
});

describe('ElevenLabs uses one approval for one paid run', () => {
  let root;

  beforeEach(async () => {
    clearElevenLabsSessionState();
    runElevenLabs.mockReset();
    root = await tempDir();
  });
  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  async function approved() {
    const quote = await createElevenLabsEstimate({ mode: 'sfx', prompt: 'door slam' }, { stagingRoot: root });
    return () => approveAndGenerateElevenLabs({
      estimateId: quote.estimateId, confirmSpend: true, stagingRoot: root,
    });
  }

  it('records the job before the run and refuses a retry after a timeout', async () => {
    let recordDuringRun = null;
    runElevenLabs.mockImplementation(async () => {
      recordDuringRun = await onlyJobRecord(root);
      throw new ElevenLabsCliError('TIMEOUT', 'timed out');
    });
    const generate = await approved();
    await expect(generate()).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(recordDuringRun).toMatchObject({ phase: 'running' });
    expect(await onlyJobRecord(root)).toMatchObject({ phase: 'failed', code: 'TIMEOUT' });
    await expect(generate()).rejects.toMatchObject({ code: 'SPEND_AMBIGUOUS' });
    expect(runElevenLabs).toHaveBeenCalledTimes(1);
  });

  it('allows a retry when the CLI could not be started', async () => {
    runElevenLabs.mockRejectedValue(new ElevenLabsCliError('SPAWN_FAILED', 'no such file'));
    const generate = await approved();
    await expect(generate()).rejects.toMatchObject({ code: 'SPAWN_FAILED' });
    await expect(generate()).rejects.toMatchObject({ code: 'SPAWN_FAILED' });
    expect(runElevenLabs).toHaveBeenCalledTimes(2);
  });

  it('runs once when two requests arrive together', async () => {
    runElevenLabs.mockRejectedValue(new ElevenLabsCliError('CLI_FAILED', 'server error'));
    const generate = await approved();
    const results = await Promise.allSettled([generate(), generate()]);
    expect(results.map((r) => r.reason.code).sort()).toEqual(['CLI_FAILED', 'SPEND_RESERVED']);
    expect(runElevenLabs).toHaveBeenCalledTimes(1);
  });
});

describe('Tripo Studio uses one approval for one paid run', () => {
  let root;

  beforeEach(async () => {
    clearTripoMcpSessionState();
    callTripoMcpTool.mockReset();
    root = await tempDir();
  });
  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  function approved() {
    const quote = createTripoMcpEstimate({ mode: 'text_to_model', prompt: 'barrel', face_limit: 8000 });
    return () => approveAndGenerateTripoMcp({
      projectRoot: root,
      redirectUrl: 'http://localhost/callback',
      stagingRoot: path.join(root, 'staging'),
      estimateId: quote.estimateId,
      confirmSpend: true,
    });
  }

  // Runs first: a successful connection is cached for the rest of the file.
  it('keeps the approval when Studio cannot be reached', async () => {
    createTripoMcpSdkClient.mockImplementationOnce(() => ({
      connect: vi.fn(async () => { throw new Error('unreachable'); }),
    }));
    callTripoMcpTool.mockResolvedValue({ ok: false, error: 'rejected' });
    const generate = approved();
    await expect(generate()).rejects.toThrow('unreachable');
    expect(callTripoMcpTool).not.toHaveBeenCalled();
    await expect(generate()).rejects.toMatchObject({ code: 'GENERATE_FAILED' });
    expect(callTripoMcpTool).toHaveBeenCalledTimes(1);
  });

  it('records the job and refuses a retry once the paid call has failed', async () => {
    callTripoMcpTool.mockRejectedValue(new Error('connection lost'));
    const generate = approved();
    await expect(generate()).rejects.toThrow('connection lost');
    expect(await onlyJobRecord(path.join(root, 'staging'))).toMatchObject({ phase: 'submitting' });
    await expect(generate()).rejects.toMatchObject({ code: 'SPEND_AMBIGUOUS' });
    expect(callTripoMcpTool).toHaveBeenCalledTimes(1);
  });
});
