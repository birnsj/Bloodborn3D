import { describe, expect, it } from 'vitest';
import { createParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';
import {
  buildParticleAiMessages,
  parseAndValidateParticleAi,
} from '../particles/particleAiPrompt.js';

function warmFlame() {
  return createParticleSystemDefinition({
    id: 'fx_warm_flame',
    name: 'Warm Flame',
    emitters: [{
      id: 'em_flame',
      name: 'Flame',
      textureAssetId: 'tex_particle_fire_01',
      sizeMin: 0.4,
      sizeMax: 0.8,
      emissionRate: 30,
    }],
  });
}

const rewrite = JSON.stringify({
  name: 'Bigger Fire',
  emitters: [{
    id: 'em_new',
    name: 'Blast',
    textureAssetId: 'tex_particle_spark_01',
    sizeMin: 1.2,
    sizeMax: 2.4,
    emissionRate: 30,
  }],
});

describe('particle AI edit', () => {
  it('sends the open effect on Generate', () => {
    const current = warmFlame();
    const [, user] = buildParticleAiMessages({
      prompt: 'make this bigger',
      currentEffect: current,
      refine: false,
    });
    expect(user.content).toContain('fx_warm_flame');
    expect(user.content).toContain('Warm Flame');
    expect(user.content).toContain('tex_particle_fire_01');
    expect(user.content).toContain('make this bigger');
    expect(user.content).not.toContain('Create a complete particle effect');
  });

  it('keeps the effect name and texture when the model rewrites the emitters', () => {
    const current = warmFlame();
    const result = parseAndValidateParticleAi(rewrite, current, false, {
      prompt: 'make this bigger',
    });
    expect(result.ok).toBe(true);
    expect(result.value.id).toBe('fx_warm_flame');
    expect(result.value.name).toBe('Warm Flame');
    expect(result.value.emitters[0].id).toBe('em_flame');
    expect(result.value.emitters[0].textureAssetId).toBe('tex_particle_fire_01');
    expect(result.value.emitters[0].sizeMin).toBe(1.2);
    expect(result.value.emitters[0].sizeMax).toBe(2.4);
  });

  it('lets a texture request change the sprite', () => {
    const current = warmFlame();
    const result = parseAndValidateParticleAi(rewrite, current, false, {
      prompt: 'change texture',
    });
    expect(result.ok).toBe(true);
    expect(result.value.emitters[0].textureAssetId).toBe('tex_particle_spark_01');
    expect(result.value.name).toBe('Warm Flame');
  });

  it('still creates an effect when none is open', () => {
    const result = parseAndValidateParticleAi(JSON.stringify({
      name: 'Sparks',
      emitters: [{ name: 'Main', emissionRate: 20, textureAssetId: 'tex_particle_spark_01' }],
    }));
    expect(result.ok).toBe(true);
    expect(result.value.name).toBe('Sparks');
  });
});
