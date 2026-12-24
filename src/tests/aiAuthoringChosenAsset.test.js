import { describe, expect, it } from 'vitest';
import {
  pinLevelAiChosenMaterial,
  pinMaterialAiChosenTexture,
  pinParticleAiChosenTexture,
  promptUsesChosenAsset,
} from '../editor/aiAuthoring/aiAuthoringChosenAsset.js';
import { buildLevelAiMessages } from '../editor/aiAuthoring/levelAiPrompt.js';
import { buildMaterialAiMessages } from '../materials/materialAiPrompt.js';
import { buildParticleAiMessages } from '../particles/particleAiPrompt.js';
import { createMaterialDefinition } from '../materials/MaterialDefinition.js';
import { createParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

describe('AI Authoring chosen asset', () => {
  it('treats use this and change texture as a request to apply the dropdown asset', () => {
    expect(promptUsesChosenAsset('use this')).toBe(true);
    expect(promptUsesChosenAsset('change texture')).toBe(true);
    expect(promptUsesChosenAsset('Rename the wall to Door')).toBe(false);
  });

  it('names the chosen material in the level prompt', () => {
    const messages = buildLevelAiMessages({
      prompt: 'use this',
      chosenAsset: { id: 'mat_wood', name: 'Wood' },
    });
    expect(messages[1].content).toContain('mat_wood');
    expect(messages[1].content).toContain('Wood');
  });

  it('assigns the chosen material when the model reply cannot be parsed', () => {
    const pinned = pinLevelAiChosenMaterial(
      { ok: false, error: 'Model did not return a command plan' },
      { prompt: 'change texture', materialId: 'mat_wood', actorIds: ['wall'] },
    );
    expect(pinned).toEqual({
      ok: true,
      value: { ops: [{ op: 'setBrushMaterial', actorId: 'wall', materialId: 'mat_wood' }] },
    });
  });

  it('leaves a rename plan alone when the prompt does not ask to use the chosen asset', () => {
    const plan = { ok: true, value: { ops: [{ op: 'rename', actorId: 'wall', name: 'Door' }] } };
    expect(pinLevelAiChosenMaterial(plan, {
      prompt: 'Rename the wall to Door',
      materialId: 'mat_wood',
      actorIds: ['wall'],
    })).toBe(plan);
  });

  it('sets the material base color map to the chosen texture', () => {
    const current = createMaterialDefinition({ id: 'mat_a', name: 'A' });
    const pinned = pinMaterialAiChosenTexture(
      { ok: false, error: 'bad' },
      current,
      { prompt: 'use this', textureId: 'tex_wood' },
    );
    expect(pinned.ok).toBe(true);
    expect(pinned.value.id).toBe('mat_a');
    expect(pinned.value.baseColorMapId).toBe('tex_wood');
    const [system] = buildMaterialAiMessages({
      prompt: 'use this',
      chosenAsset: { id: 'tex_wood', name: 'Wood' },
    });
    expect(system.content).toContain('tex_wood');
  });

  it('sets particle emitter textures to the chosen texture', () => {
    const current = createParticleSystemDefinition({
      id: 'fx_a',
      name: 'A',
      emitters: [{ id: 'em1', name: 'Main', textureAssetId: 'tex_particle_smoke_01' }],
    });
    const pinned = pinParticleAiChosenTexture(
      { ok: true, value: current },
      current,
      { prompt: 'change texture', textureId: 'tex_particle_spark_01' },
    );
    expect(pinned.ok).toBe(true);
    expect(pinned.value.emitters[0].textureAssetId).toBe('tex_particle_spark_01');
    const [system] = buildParticleAiMessages({
      prompt: 'use this',
      chosenAsset: { id: 'tex_particle_spark_01', name: 'Spark' },
    });
    expect(system.content).toContain('tex_particle_spark_01');
  });
});
