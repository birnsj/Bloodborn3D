import { describe, expect, it } from 'vitest';
import { parseAndValidateMaterialAi } from '../materials/materialAiPrompt.js';
import { parseAndValidateParticleAi } from '../particles/particleAiPrompt.js';
import { parseAndValidateWorldAi } from '../editor/aiAuthoring/worldAiPrompt.js';
import { parseAndValidateContentAi } from '../editor/aiAuthoring/contentAiPrompt.js';
import { parseAndValidateCharacterAi } from '../characters/characterAiPrompt.js';
import { parseAndValidateAnimationAi } from '../animation/animationAiPrompt.js';
import {
  LEVEL_AI_ALLOWED_OPS,
  parseAndValidateLevelAi,
} from '../editor/aiAuthoring/levelAiPrompt.js';
import { recommendModelTier } from '../providers/llm/recommendedModels.js';

describe('AI authoring parsers', () => {
  it('parses material JSON and rejects code', () => {
    const ok = parseAndValidateMaterialAi('{"name":"Stone","shadingModel":"standard","baseColor":"#888888","roughness":0.8,"metalness":0}');
    expect(ok.ok).toBe(true);
    expect(ok.value.name).toBe('Stone');
    const bad = parseAndValidateMaterialAi('{"name":"x","fn":"function(){}"}');
    expect(bad.ok).toBe(false);
  });

  it('parses particle JSON', () => {
    const raw = JSON.stringify({
      schemaVersion: 2,
      type: 'particleSystem',
      name: 'Sparks',
      emitters: [{
        id: 'em1',
        name: 'Main',
        enabled: true,
        maxParticles: 100,
        emissionRate: 20,
        duration: 0,
        shape: 'point',
        direction: { x: 0, y: 1, z: 0 },
        speedMin: 1,
        speedMax: 2,
        lifetimeMin: 0.5,
        lifetimeMax: 1,
        blending: 'additive',
        sizeMin: 0.1,
        sizeMax: 0.2,
        sizeOverLife: [{ t: 0, value: 1 }, { t: 1, value: 0 }],
        colorOverLife: [{ t: 0, value: '#ffffff' }, { t: 1, value: '#ff8800' }],
        opacityOverLife: [{ t: 0, value: 1 }, { t: 1, value: 0 }],
      }],
    });
    const result = parseAndValidateParticleAi(raw);
    expect(result.ok).toBe(true);
    expect(result.value.emitters.length).toBeGreaterThan(0);
  });

  it('parses world / content / animation / level plans', () => {
    expect(parseAndValidateWorldAi('{"ambient":{"intensity":0.4}}').ok).toBe(true);
    expect(parseAndValidateContentAi('{"displayName":"Hero Mesh"}').value.displayName).toBe('Hero Mesh');
    expect(parseAndValidateAnimationAi('{"name":"Run Loop","loop":true}').value.loop).toBe(true);
    expect(LEVEL_AI_ALLOWED_OPS).toContain('rename');
    const plan = parseAndValidateLevelAi(
      JSON.stringify({
        ops: [
          { op: 'rename', actorId: 'a1', name: 'Marker' },
          { op: 'hack', actorId: 'a1' },
          { op: 'rename', actorId: 'nope', name: 'X' },
        ],
      }),
      { allowedActorIds: ['a1'] },
    );
    expect(plan.ok).toBe(true);
    expect(plan.value.ops).toHaveLength(1);
    expect(plan.value.ops[0].name).toBe('Marker');
  });

  it('character patch needs current character', () => {
    expect(parseAndValidateCharacterAi('{"name":"Hero"}').ok).toBe(false);
    const ok = parseAndValidateCharacterAi(
      '{"name":"Hero","heightMeters":1.8}',
      { id: 'c1', meshAssetId: 'mesh_1', name: 'Old', heightMeters: 1.7, ragdoll: {}, play: {} },
    );
    expect(ok.ok).toBe(true);
    expect(ok.value.name).toBe('Hero');
  });

  it('model tier helper stays stable', () => {
    expect(recommendModelTier({ vramGb: 8 })).toBe('small');
  });
});
