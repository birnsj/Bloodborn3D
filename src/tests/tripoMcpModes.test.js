/**
 * Tripo Studio MCP mode catalog + tool-arg builders.
 */
import { describe, expect, it } from 'vitest';
import {
  TRIPO_MCP_MODES,
  TRIPO_MCP_OMITTED_MODES,
  buildTripoMcpToolCall,
  getTripoMcpMode,
  isTripoMcpGenerationMode,
  tripoMcpFieldsForMode,
} from '../providers/tripoMcp/tripoMcpModels.js';
import { unwrapTripoMcpTaskPayload } from '../dev/tripoMcp/tripoMcpSession.js';

describe('Tripo Studio MCP modes', () => {
  it('lists generation, processing, and animation modes with MCP tools', () => {
    expect(TRIPO_MCP_MODES.map((m) => m.id)).toEqual([
      'text_to_model',
      'image_to_model',
      'multiview_to_model',
      'image_to_multiview',
      'texture',
      'convert',
      'segment',
      'complete',
      'remesh',
      'smart_uv',
      'rig',
      'retarget',
    ]);
    for (const mode of TRIPO_MCP_MODES) {
      expect(mode.tool).toMatch(/^tripo_/);
      expect(['generation', 'processing', 'animation']).toContain(mode.group);
    }
    expect(TRIPO_MCP_OMITTED_MODES.map((m) => m.id)).toEqual(expect.arrayContaining([
      'text-to-image',
      'image-to-image',
      'edit-multiview',
      'rig-check',
      'smart-segment',
    ]));
  });

  it('warns that Pose does not apply on Image / Multiview to 3D', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(
      join(process.cwd(), 'src/editor/tripoMcp/TripoMcpControls.jsx'),
      'utf8',
    );
    expect(src).toContain('bb-tripo-mcp-pose-warn');
    expect(src).toMatch(/Pose does not change Image \/ Multiview to 3D/);
    expect(src).toContain("mode.id === 'image_to_model'");
  });

  it('exposes mode-aware field catalogs', () => {
    expect(tripoMcpFieldsForMode('text_to_model').map((f) => f.id)).toEqual(
      expect.arrayContaining(['family', 'model_version', 'face_limit', 'texture_prompt']),
    );
    expect(tripoMcpFieldsForMode('rig').map((f) => f.id)).toEqual(['rig_topology', 'rig_spec']);
    expect(tripoMcpFieldsForMode('convert').map((f) => f.id)).toContain('export_format');
    expect(isTripoMcpGenerationMode('texture')).toBe(false);
    expect(isTripoMcpGenerationMode('image_to_model')).toBe(true);
  });

  it('builds MCP tool args for text, image, remesh, and rig', () => {
    const text = buildTripoMcpToolCall({
      form: {
        mode: 'text_to_model',
        prompt: 'crate',
        family: 'hd',
        model_version: 'v3.1-20260211',
        texture: true,
        pbr: true,
        face_limit: 5000,
        texture_quality: '4k',
      },
      idempotencyKey: 'idem_test',
    });
    expect(text.ok).toBe(true);
    expect(text.toolName).toBe('tripo_text_to_model');
    expect(text.args).toMatchObject({
      idempotency_key: 'idem_test',
      prompt_text: 'crate',
      family: 'hd',
      texture: true,
      texture_quality: 'detailed',
      face_limit: 5000,
    });
    expect(text.exportAfter).toBe(true);

    const textPose = buildTripoMcpToolCall({
      form: {
        mode: 'text_to_model',
        prompt: 'goblin',
        asset_category: 'character',
        pose_mode: 'tpose',
        family: 'hd',
        model_version: 'v3.1-20260211',
        texture: true,
        face_limit: 5000,
        texture_quality: 'standard',
      },
      idempotencyKey: 'idem_pose',
    });
    expect(textPose.ok).toBe(true);
    expect(textPose.args.prompt_text).toMatch(/goblin/);
    expect(textPose.args.prompt_text).toMatch(/T-pose/i);

    const image = buildTripoMcpToolCall({
      form: { mode: 'image_to_model', texture: true, face_limit: 8000, texture_quality: 'standard' },
      imageKey: 'obj_key',
      idempotencyKey: 'idem_img',
    });
    expect(image.ok).toBe(true);
    expect(image.args.image_key).toBe('obj_key');
    expect(image.args.texture_quality).toBe('standard');

    const remesh = buildTripoMcpToolCall({
      form: { mode: 'remesh', face_limit: 3000, quad: true },
      sourceModelId: 'mdl_1',
      idempotencyKey: 'idem_r',
    });
    expect(remesh.ok).toBe(true);
    expect(remesh.toolName).toBe('tripo_remesh_model');
    expect(remesh.args).toMatchObject({
      source_model_id: 'mdl_1',
      face_limit: 3000,
      quad: true,
    });

    const rig = buildTripoMcpToolCall({
      form: { mode: 'rig', rig_topology: 'biped', rig_spec: 'mixamo' },
      sourceModelId: 'mdl_2',
      idempotencyKey: 'idem_rig',
    });
    expect(rig.ok).toBe(true);
    expect(rig.toolName).toBe('tripo_rig_model');
    expect(rig.args).toMatchObject({
      source_model_id: 'mdl_2',
      topology: 'biped',
      spec: 'mixamo',
    });

    expect(buildTripoMcpToolCall({
      form: { mode: 'remesh', face_limit: 3000 },
    }).code).toBe('MISSING_MODEL');
  });

  it('maps convert to export_model', () => {
    const mode = getTripoMcpMode('convert');
    expect(mode.tool).toBe('tripo_export_model');
    const built = buildTripoMcpToolCall({
      form: { mode: 'convert', export_format: 'fbx' },
      sourceModelId: 'mdl_x',
      idempotencyKey: 'idem_c',
    });
    expect(built.isExport).toBe(true);
    expect(built.args.format).toBe('fbx');
  });

  it('unwraps nested Tripo MCP task payloads for status polling', () => {
    const flat = unwrapTripoMcpTaskPayload({
      task: {
        status: 'success',
        model_ids: ['mdl_1'],
        progress: 100,
        task_id: 'task_1',
      },
    });
    expect(flat.status).toBe('success');
    expect(flat.model_ids).toEqual(['mdl_1']);
    expect(flat.progress).toBe(100);
    expect(flat.task_id).toBe('task_1');
  });
});
