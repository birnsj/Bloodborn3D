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

  const fireAndSmoke = (smoke = {}) => createParticleSystemDefinition({
    id: 'fx_campfire',
    name: 'Campfire',
    emitters: [
      { id: 'em_flame', name: 'Flame', textureAssetId: 'tex_particle_fire_01' },
      { id: 'em_smoke', name: 'Smoke', textureAssetId: 'tex_particle_smoke_01', ...smoke },
    ],
  });
  const edit = (current, emitters, prompt) => parseAndValidateParticleAi(
    JSON.stringify({ emitters }),
    current,
    false,
    { prompt },
  ).value.emitters;

  it('adds an emitter the model returns, with or without the existing ones', () => {
    const embers = { id: 'em_embers', name: 'Embers', textureAssetId: 'tex_particle_spark_01' };
    const full = edit(warmFlame(), [{ id: 'em_flame' }, embers], 'add embers');
    expect(full.map((e) => e.id)).toEqual(['em_flame', 'em_embers']);
    const partial = edit(warmFlame(), [embers], 'add embers');
    expect(partial.map((e) => e.name)).toEqual(['Flame', 'Embers']);
    expect(partial[0].textureAssetId).toBe('tex_particle_fire_01');
    expect(partial[1].textureAssetId).toBe('tex_particle_spark_01');
  });

  it('gives an added emitter its own id when the model reuses one', () => {
    const result = edit(warmFlame(), [{ id: 'em_flame' }, { id: 'em_flame', name: 'Glow' }], 'add a glow');
    expect(result.map((e) => e.name)).toEqual(['Flame', 'Glow']);
    expect(new Set(result.map((e) => e.id)).size).toBe(2);
  });

  it('removes an emitter only when the prompt asks to', () => {
    const reply = [{ id: 'em_smoke', sizeMax: 3 }];
    const kept = edit(fireAndSmoke(), reply, 'make the smoke bigger');
    expect(kept.map((e) => e.id)).toEqual(['em_flame', 'em_smoke']);
    expect(kept[0].textureAssetId).toBe('tex_particle_fire_01');
    expect(kept[1].sizeMax).toBe(3);

    const removed = edit(fireAndSmoke(), reply, 'remove the flame');
    expect(removed.map((e) => e.id)).toEqual(['em_smoke']);
    expect(removed[0].textureAssetId).toBe('tex_particle_smoke_01');
  });

  it('matches by name when the model changes ids', () => {
    const result = edit(fireAndSmoke(), [{ id: 'a', name: 'smoke', sizeMax: 3 }], 'delete the flame');
    expect(result.map((e) => e.id)).toEqual(['em_smoke']);
    expect(result[0].sizeMax).toBe(3);
  });

  it('keeps a locked emitter when asked to remove, and every emitter when the reply matches none', () => {
    const locked = edit(fireAndSmoke({ parameterLocks: ['sizeMax'] }), [{ id: 'em_flame' }], 'remove the smoke');
    expect(locked.map((e) => e.id)).toEqual(['em_flame', 'em_smoke']);
    expect(edit(fireAndSmoke(), [], 'remove the smoke')).toHaveLength(2);
  });

  it('pairs renamed, reordered emitters by what they kept', () => {
    const result = edit(fireAndSmoke(), [
      { id: 'a', name: 'Haze', textureAssetId: 'tex_particle_smoke_01', sizeMax: 3 },
      { id: 'b', name: 'Blaze', textureAssetId: 'tex_particle_fire_01', sizeMax: 2 },
    ], 'make it bigger');
    expect(result.map((e) => [e.id, e.sizeMax])).toEqual([['em_flame', 2], ['em_smoke', 3]]);
  });

  it('does not drop an omitted emitter when something else is being removed', () => {
    const reply = [{ id: 'em_flame', gravity: 0 }];
    for (const prompt of ['remove the gravity', 'remove the gravity from the smoke', "delete the smoke's drag"]) {
      expect(edit(fireAndSmoke(), reply, prompt).map((e) => e.id)).toEqual(['em_flame', 'em_smoke']);
    }
    expect(edit(fireAndSmoke(), reply, 'delete the second layer').map((e) => e.id)).toEqual(['em_flame']);
  });

  it('removes the named emitter when the reply also renamed the one it kept', () => {
    const reply = [{ id: 'a', name: 'Haze', sizeMax: 3 }];
    const result = edit(fireAndSmoke(), reply, 'remove the flame');
    expect(result.map((e) => [e.id, e.sizeMax])).toEqual([['em_smoke', 3]]);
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
