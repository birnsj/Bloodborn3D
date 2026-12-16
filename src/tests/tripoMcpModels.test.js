/**
 * Tripo Studio MCP — form validation + reference credit estimates.
 */
import { describe, expect, it } from 'vitest';
import {
  READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT,
  READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT,
  TRIPO_MCP_CHARACTER_GENERATION_PRESETS,
  TRIPO_MCP_DEFAULT_FORM,
  TRIPO_MCP_MODES,
  TRIPO_MCP_PROP_GENERATION_PRESETS,
  TRIPO_MCP_SERVER_URL,
  createDefaultTripoMcpFormValues,
  estimateTripoMcpCredits,
  getTripoMcpCharacterPreset,
  matchTripoMcpPropPresetId,
  summarizeTripoMcpSettings,
  tripoMcpPresetForCategory,
  validateTripoMcpForm,
} from '../providers/tripoMcp/tripoMcpModels.js';
import { parseMcpToolResult } from '../dev/tripoMcp/tripoMcpClient.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
} from '../providers/tripo/tripoModels.js';
import {
  buildTestTriangleGlb,
  computeGlbAabbMeters,
} from '../dev/mesh/glbPivot.js';
import {
  clearTripoMcpSessionState,
  createTripoMcpEstimate,
  ensureTripoMcpCharacterNormalize,
  recoverLatestTripoMcpJob,
  writeTripoMcpJobSidecar,
} from '../dev/tripoMcp/tripoMcpSession.js';
import { TRIPO_MCP_SEED_JOB_ID } from '../dev/mesh/threeDApiSeeds.js';

describe('Tripo Studio MCP models', () => {
  it('exposes Studio MCP endpoint and default image mode', () => {
    expect(TRIPO_MCP_SERVER_URL).toContain('msapi.tripo3d.ai/mcp');
    expect(TRIPO_MCP_MODES.map((m) => m.id)).toContain('text_to_model');
    expect(TRIPO_MCP_MODES.map((m) => m.id)).toContain('rig');
    expect(createDefaultTripoMcpFormValues()).toMatchObject({
      mode: TRIPO_MCP_DEFAULT_FORM.mode,
      face_limit: TRIPO_MCP_DEFAULT_FORM.face_limit,
      character_age: 'adult',
      character_height_meters: 1.75,
    });
    expect(TRIPO_CHARACTER_YAW_TO_MESHY).toBeCloseTo(-Math.PI / 2, 6);
    expect(MESHY_FACING_YAW_VERSION).toBe(10);
  });

  it('quotes reference Studio credits for HD v3.1 + standard PBR (+ export follow-on)', () => {
    const quote = estimateTripoMcpCredits(TRIPO_MCP_DEFAULT_FORM);
    expect(quote.ok).toBe(true);
    expect(quote.currency).toBe('studio_credits');
    expect(TRIPO_MCP_DEFAULT_FORM.texture_quality).toBe('standard');
    // 15 mesh + 10 texture + 5 PBR + 5 export
    expect(quote.credits).toBe(35);
    expect(quote.breakdown.mesh).toBe(15);
    expect(quote.breakdown.texture).toBe(10);
    expect(quote.breakdown.pbr).toBe(5);
    expect(quote.breakdown.export).toBe(5);
  });

  it('exposes Object/Character quality presets (no Stylized) with readable texture prompts', () => {
    expect(TRIPO_MCP_PROP_GENERATION_PRESETS.map((p) => p.id)).toEqual([
      'high', 'medium', 'low', 'high-quad',
    ]);
    expect(TRIPO_MCP_CHARACTER_GENERATION_PRESETS.map((p) => p.id)).toEqual([
      'high', 'medium', 'low', 'high-quad',
    ]);
    for (const preset of TRIPO_MCP_PROP_GENERATION_PRESETS) {
      expect(preset.texture_prompt).toBe(READABLE_TRIPO_MCP_PROP_TEXTURE_PROMPT);
    }
    for (const preset of TRIPO_MCP_CHARACTER_GENERATION_PRESETS) {
      expect(preset.texture_prompt).toBe(READABLE_TRIPO_MCP_CHARACTER_TEXTURE_PROMPT);
    }
    expect(matchTripoMcpPropPresetId(TRIPO_MCP_DEFAULT_FORM)).toBe('medium');
    expect(tripoMcpPresetForCategory('character').id).toBe('high');
    expect(getTripoMcpCharacterPreset('high').face_limit).toBe(15000);
    const highQuad = estimateTripoMcpCredits({
      ...getTripoMcpCharacterPreset('high-quad'),
      mode: 'image_to_model',
    });
    // 15 mesh + 20 detailed + 5 PBR + 5 HD quad + 5 export
    expect(highQuad.credits).toBe(50);
    expect(highQuad.breakdown.quad).toBe(5);
  });

  it('quotes Smart Mesh P1 base without inventing texture', () => {
    const quote = estimateTripoMcpCredits({
      ...TRIPO_MCP_DEFAULT_FORM,
      family: 'smart_mesh',
      model_version: 'Nexus-v1.0-20260214',
      texture: false,
      pbr: false,
    });
    // Smart mesh base 35, no texture/PBR/quad; +5 export follow-on
    expect(quote.credits).toBe(40);
  });

  it('requires a prompt for text mode', () => {
    const bad = validateTripoMcpForm({ mode: 'text_to_model', prompt: '' });
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('MISSING_PROMPT');
    const good = validateTripoMcpForm({
      mode: 'text_to_model',
      prompt: 'a wooden crate',
      face_limit: 10000,
    });
    expect(good.ok).toBe(true);
    expect(good.form.prompt).toBe('a wooden crate');
  });

  it('summarizes settings for the spend dialog', () => {
    const text = summarizeTripoMcpSettings({
      ...TRIPO_MCP_DEFAULT_FORM,
      mode: 'text_to_model',
      prompt: 'lantern',
    });
    expect(text).toContain('Category: Object');
    expect(text).toContain('Text to 3D');
    expect(text).toContain('lantern');
    expect(text).toMatch(/Texture prompt:/);
  });
});

describe('Tripo Studio MCP tool result parse', () => {
  it('parses JSON text content', () => {
    const parsed = parseMcpToolResult({
      content: [{ type: 'text', text: '{"task_id":"t1"}' }],
    });
    expect(parsed.ok).toBe(true);
    expect(parsed.data.task_id).toBe('t1');
  });

  it('surfaces isError tools', () => {
    const parsed = parseMcpToolResult({
      isError: true,
      content: [{ type: 'text', text: 'nope' }],
    });
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toContain('nope');
  });
});

describe('Tripo Studio MCP estimate gate', () => {
  it('creates an estimate that requires confirmSpend later', () => {
    clearTripoMcpSessionState();
    const est = createTripoMcpEstimate({
      mode: 'text_to_model',
      prompt: 'barrel',
      face_limit: 8000,
    });
    expect(est.ok).toBe(true);
    expect(est.estimateId).toMatch(/^est_/);
    expect(est.credits).toBeGreaterThan(0);
    expect(est.summary).toContain('Text to 3D');
  });
});

describe('Tripo Studio character staging bake', () => {
  it('scales Character GLBs to Adult height and Meshy ±Z facing (wider X)', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-norm-'));
    const rel = 'jobs/short.glb';
    const abs = path.join(dir, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    // Wider Z = raw Tripo ±X facing before bake.
    const glb = buildTestTriangleGlb([
      -0.08, 0, -0.25,
      0.08, 0, -0.25,
      0, 0.55, 0.25,
    ]);
    await fs.writeFile(abs, glb);
    const next = await ensureTripoMcpCharacterNormalize(dir, {
      relativePath: rel,
      form: {
        asset_category: 'character',
        character_height_meters: 1.75,
      },
    });
    expect(next.meshyFacingYaw).toBe(true);
    expect(next.meshyFacingYawVersion).toBe(MESHY_FACING_YAW_VERSION);
    const after = computeGlbAabbMeters(await fs.readFile(abs));
    expect(after.min.y).toBeCloseTo(0, 3);
    expect(after.size.y).toBeCloseTo(1.75, 2);
    expect(after.size.x).toBeGreaterThan(after.size.z);
  });
});

describe('Tripo Studio last-model recover', () => {
  it('reloads the latest generate from disk after memory clear', async () => {
    clearTripoMcpSessionState();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-recover-'));
    const rel = 'jobs/job_remember.glb';
    const abs = path.join(dir, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buildTestTriangleGlb([
      -0.2, 0, -0.1,
      0.2, 0, -0.1,
      0, 1.75, 0.1,
    ]));
    await writeTripoMcpJobSidecar(dir, {
      id: 'job_remember',
      phase: 'succeeded',
      relativePath: rel,
      form: { asset_category: 'character', character_height_meters: 1.75 },
      mode: 'image_to_model',
      resultKind: 'mesh',
      updatedAt: Date.now(),
    });
    clearTripoMcpSessionState();
    const recovered = await recoverLatestTripoMcpJob({ stagingRoot: dir });
    expect(recovered.ok).toBe(true);
    expect(recovered.job?.id).toBe('job_remember');
    expect(recovered.job?.relativePath).toBe(rel);
    expect(recovered.job?.phase).toBe('succeeded');
    expect(recovered.job?.seed).not.toBe(true);
  });

  it('recovers an orphaned staged GLB when no sidecar exists', async () => {
    clearTripoMcpSessionState();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-orphan-'));
    const abs = path.join(dir, 'jobs', 'job_orphan.glb');
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buildTestTriangleGlb([
      -0.1, 0, -0.05,
      0.1, 0, -0.05,
      0, 0.9, 0.05,
    ]));
    const recovered = await recoverLatestTripoMcpJob({ stagingRoot: dir });
    expect(recovered.job?.relativePath).toMatch(/jobs\/job_orphan\.glb$/i);
    expect(recovered.job?.phase).toBe('succeeded');
    expect(recovered.job?.seed).not.toBe(true);
  });

  it('seeds the tracked goblin when Studio staging has no generate yet', async () => {
    clearTripoMcpSessionState();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-seed-'));
    const recovered = await recoverLatestTripoMcpJob({ stagingRoot: dir });
    expect(recovered.job?.id).toBe(TRIPO_MCP_SEED_JOB_ID);
    expect(recovered.job?.seed).toBe(true);
    expect(recovered.job?.phase).toBe('succeeded');
    expect(recovered.job?.relativePath).toMatch(/jobs\/tripo-mcp-seed\.glb$/i);
  });

  it('honors latest.json pointing at the goblin seed over older generates (Discard)', async () => {
    clearTripoMcpSessionState();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-seed-latest-'));
    const jobs = path.join(dir, 'jobs');
    await fs.mkdir(jobs, { recursive: true });
    await fs.writeFile(
      path.join(jobs, 'job_old.glb'),
      buildTestTriangleGlb([
        -0.1, 0, -0.05,
        0.1, 0, -0.05,
        0, 0.9, 0.05,
      ]),
    );
    await fs.writeFile(
      path.join(jobs, 'job_old.json'),
      JSON.stringify({
        id: 'job_old',
        phase: 'succeeded',
        relativePath: 'jobs/job_old.glb',
        updatedAt: 2_000,
      }, null, 2),
      'utf8',
    );
    await fs.writeFile(
      path.join(jobs, 'latest.json'),
      JSON.stringify({ jobId: TRIPO_MCP_SEED_JOB_ID, updatedAt: 9_000 }, null, 2),
      'utf8',
    );
    const recovered = await recoverLatestTripoMcpJob({ stagingRoot: dir });
    expect(recovered.job?.id).toBe(TRIPO_MCP_SEED_JOB_ID);
    expect(recovered.job?.seed).toBe(true);
  });
});
