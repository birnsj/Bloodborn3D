import { describe, expect, it, vi } from 'vitest';
import {
  buildParticleAiMessages,
  particleDefinitionFromAiResponse,
} from '../particles/particleAiPrompt.js';
import { extractJsonObject } from '../core/aiPromptText.js';
import { generateParticleEffectFromPrompt } from '../particles/particleAiGenerate.js';
import { createParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

describe('particleAiPrompt', () => {
  it('builds system+user messages with schema and textures', () => {
    const messages = buildParticleAiMessages({
      prompt: 'looping green poisonous gas',
      textureIds: ['tex_particle_smoke_01', 'tex_particle_fire_01'],
      sampleSummaries: [{ name: 'Steam', category: 'Smoke and Gas', description: 'Hot steam' }],
    });
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('tex_particle_smoke_01');
    expect(messages[0].content).toContain('emitters');
    expect(messages[1].content).toContain('looping green poisonous gas');
  });

  it('extracts JSON from fenced replies', () => {
    const obj = extractJsonObject('Here:\n```json\n{"name":"X","emitters":[]}\n```');
    expect(obj.name).toBe('X');
  });

  it('normalizes a valid AI payload and refuses code', () => {
    const def = particleDefinitionFromAiResponse(JSON.stringify({
      name: 'Gas',
      category: 'Smoke and Gas',
      emitters: [{
        name: 'Cloud',
        emissionRate: 20,
        textureAssetId: 'tex_particle_smoke_01',
        colorOverLife: [{ t: 0, value: '#33ff33' }, { t: 1, value: '#003300' }],
      }],
    }));
    expect(def.schemaVersion).toBe(2);
    expect(def.emitters[0].textureAssetId).toBe('tex_particle_smoke_01');

    expect(() => particleDefinitionFromAiResponse('function evil(){ return 1 }')).toThrow(/code|JSON/i);
  });
});

describe('particleAiGenerate gate', () => {
  it('returns an estimate without spending', async () => {
    const fetchEstimate = vi.fn(async () => ({ ok: true, estimateId: 'est_1', estimatedCost: 0.02 }));
    const fetchChat = vi.fn();
    const result = await generateParticleEffectFromPrompt({
      prompt: 'campfire',
      estimateOnly: true,
      fetchEstimate,
      fetchChat,
    });
    expect(result.status).toBe('estimate');
    expect(result.estimateId).toBe('est_1');
    expect(fetchChat).not.toHaveBeenCalled();
  });

  it('requires confirmSpend before chat', async () => {
    await expect(generateParticleEffectFromPrompt({
      prompt: 'campfire',
      estimateId: 'est_1',
      confirmSpend: false,
      fetchEstimate: async () => ({ estimateId: 'est_1' }),
      fetchChat: async () => ({ reply: '{}' }),
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
  });

  it('applies mocked chat JSON after approve', async () => {
    const current = createParticleSystemDefinition({ id: 'fx_keep', name: 'Old' });
    const reply = JSON.stringify({
      name: 'Poison Gas',
      emitters: [{ name: 'Gas', emissionRate: 25, textureAssetId: 'tex_particle_smoke_08' }],
    });
    const result = await generateParticleEffectFromPrompt({
      prompt: 'poison gas',
      currentEffect: current,
      confirmSpend: true,
      estimateId: 'est_2',
      fetchEstimate: async () => ({ estimateId: 'est_2' }),
      fetchChat: async () => ({ reply }),
    });
    expect(result.status).toBe('generated');
    expect(result.definition.id).toBe('fx_keep');
    expect(result.definition.name).toBe('Poison Gas');
    expect(result.definition.emitters[0].textureAssetId).toBe('tex_particle_smoke_08');
  });
});
