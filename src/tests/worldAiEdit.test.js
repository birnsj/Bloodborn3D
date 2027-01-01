import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';
import { applyWorldAiPatch } from '../editor/aiAuthoring/applyWorldAiPatch.js';
import {
  WORLD_AI_CONTEXT_CHAR_BUDGET,
  buildWorldAiContext,
  buildWorldAiMessages,
  parseAndValidateWorldAi,
  planWorldAiApply,
  worldAiMessagesTooLarge,
} from '../editor/aiAuthoring/worldAiPrompt.js';

function lightActor(id, name, lightType = 'directional') {
  return {
    id,
    name,
    getComponent: (type) => (type === 'Light' ? { lightType } : null),
  };
}

function sampleWorld() {
  const world = new World({ name: 'world-ai' });
  world.actors = [
    lightActor('sun_1', 'Directional Sun', 'directional'),
    { id: 'crate_1', name: 'Crate', getComponent: () => null },
  ];
  world.scene.fog.type = 'linear';
  world.scene.fog.near = 200;
  world.scene.fog.far = 4000;
  world.postProcessing.effects.bloom.intensity = 1.4;
  world.postProcessing.effects.ssao.enabled = true;
  world.postProcessing.enabled = true;
  return world;
}

const registry = {
  assets: [
    { id: 'sky_dusk', kind: 'skybox', name: 'Dusk Sky' },
    { id: 'tex_studio', kind: 'texture', name: 'Studio HDR', path: 'studio.hdr', meta: { format: 'hdr' } },
    { id: 'tex_lut', kind: 'texture', name: 'Warm LUT', path: 'warm.png' },
    { id: 'aud_theme', kind: 'audio', name: 'Theme' },
    { id: 'mesh_box', kind: 'mesh', name: 'Box' },
  ],
};

describe('world AI edit', () => {
  it('sends the current world settings on Generate', () => {
    const summary = {
      ambient: { color: '#8899aa', intensity: 0.4 },
      scene: { fog: { type: 'linear', density: 0.02 } },
    };
    const [, user] = buildWorldAiMessages({
      prompt: 'make the fog thicker',
      worldSummary: summary,
      refine: false,
    });
    expect(user.content).toContain('0.02');
    expect(user.content).toContain('#8899aa');
    expect(user.content).toContain('make the fog thicker');
    expect(user.content).toContain('sparse patch');
  });

  it('covers lighting, fog, renderer, bloom, and god rays without exceeding the context budget', () => {
    const world = sampleWorld();
    const context = buildWorldAiContext({ world, registry });
    const messages = buildWorldAiMessages({
      prompt: 'Make the level significantly darker, strengthen light shafts through ceiling openings, and maintain visibility in shadowed areas.',
      worldSummary: context,
    });
    const blob = messages.map((msg) => msg.content).join('\n');
    expect(context.truncated).toBe(false);
    expect(blob.length).toBeLessThanOrEqual(WORLD_AI_CONTEXT_CHAR_BUDGET + 2000);
    expect(blob).toContain('playIntensity');
    expect(blob).toContain('toneMappingExposure');
    expect(blob).toContain('shadowMapEnabled');
    expect(blob).toContain('godRays');
    expect(blob).toContain('bloom');
    expect(blob).toContain('volumetric');
    expect(blob).toContain('volumetricLight');
    expect(blob).toContain('skyboxAssetId');
    expect(blob).toContain('light shafts');
    expect(blob).toContain('Atmospheric haze');
    expect(context.settings.post.effects.bloom.intensity).toBe(1.4);
    expect(context.settings.post.effects.ssao.enabled).toBe(true);
    expect(worldAiMessagesTooLarge(messages)).toBe(false);
  });

  it('rejects a World Settings AI request that stays over the character budget', () => {
    const world = sampleWorld();
    const context = buildWorldAiContext({ world, registry });
    expect(() => buildWorldAiMessages({
      prompt: 'x'.repeat(WORLD_AI_CONTEXT_CHAR_BUDGET + 3000),
      worldSummary: context,
    })).toThrow(/too large/);
  });

  it('shortens bulky catalogs instead of dropping current settings', () => {
    const world = sampleWorld();
    const textures = Array.from({ length: 900 }, (_, i) => ({
      id: `tex_${i}`,
      kind: 'texture',
      name: `Texture ${i} with a fairly long display name`,
      path: `tex_${i}.png`,
    }));
    const context = buildWorldAiContext({
      world,
      registry: { assets: [...registry.assets, ...textures] },
    });
    expect(context.truncated).toBe(true);
    expect(context.settings.ambient.intensity).toBe(world.ambient.intensity);
    expect(context.settings.post.effects.bloom.intensity).toBe(1.4);
    expect(context.catalogs.textures.length).toBeLessThan(20);
  });

  it('maps designer terms, keeps nested values, and rejects bad references', () => {
    const world = sampleWorld();
    const parsed = parseAndValidateWorldAi(JSON.stringify({
      renderer: { exposure: 0.4, shadows: true },
      scene: {
        haze: { type: 'linear', far: 2500 },
        skyboxAssetId: 'missing_sky',
      },
      lightShafts: { enabled: true, weight: 0.7 },
      post: { effects: { bloom: { intensity: 0.6 } } },
      ambient: { playIntensity: 0.22, cameraMode: 'firstPerson' },
      unsupported: ['Create a new fill light'],
    }), { world, registry, prompt: 'darker with light shafts and haze' });
    expect(parsed.ok).toBe(true);
    expect(parsed.value.renderer.toneMappingExposure).toBe(0.4);
    expect(parsed.value.renderer.shadowMapEnabled).toBe(true);
    expect(parsed.value.scene.fog.far).toBe(2500);
    expect(parsed.value.post.effects.godRays.weight).toBe(0.7);
    expect(parsed.value.post.effects.godRays.lightActorId).toBe('sun_1');
    expect(parsed.value.post.enabled).toBe(true);
    expect(parsed.value.unsupported.join(' ')).toMatch(/missing_sky|Create a new fill light|playIntensity.cameraMode|cameraMode/);

    const { after } = planWorldAiApply(world, parsed.value);
    expect(after.scene.fog.near).toBe(200);
    expect(after.post.effects.bloom.intensity).toBe(0.6);
    expect(after.post.effects.bloom.radius).toBe(world.postProcessing.effects.bloom.radius);
    expect(after.post.effects.ssao.enabled).toBe(true);
    expect(Object.keys(after.post.effects)).toEqual(Object.keys(world.postProcessing.effects));
  });

  it('maps volumetric light shafts onto fog and keeps god rays separate', () => {
    const world = sampleWorld();
    const parsed = parseAndValidateWorldAi(JSON.stringify({
      scene: { fog: { volumetricLight: true, volumetricLightIntensity: 9 } },
    }), { world, registry, prompt: 'add light shafts through the ceiling openings' });
    expect(parsed.ok).toBe(true);
    expect(parsed.value.scene.fog.volumetricLight).toBe(true);
    expect(parsed.value.scene.fog.volumetric).toBe(true);
    const { after } = planWorldAiApply(world, parsed.value);
    expect(after.scene.fog.volumetric).toBe(true);
    expect(after.scene.fog.volumetricLight).toBe(true);
    expect(after.scene.fog.volumetricLightIntensity).toBe(4);
    expect(after.post.effects.godRays.enabled).toBe(world.postProcessing.effects.godRays.enabled);
  });

  it('reports truncated replies and actor-light requests', () => {
    expect(parseAndValidateWorldAi('{"ambient":{"intensity":0.2').ok).toBe(false);
    const parsed = parseAndValidateWorldAi(
      '{"ambient":{"intensity":0.2}}',
      { prompt: 'make level way darker and spread out some lights' },
    );
    expect(parsed.ok).toBe(true);
    expect(parsed.value.unsupported.join(' ')).toMatch(/light actors/i);
  });

  it('applies a multi-setting patch as one undo and skips a no-op', () => {
    const world = sampleWorld();
    const history = new HistoryStack();
    const beforeExposure = world.renderer.toneMappingExposure;
    const beforeBloom = world.postProcessing.effects.bloom.intensity;
    const status = applyWorldAiPatch({
      world,
      patch: {
        ambient: { intensity: 0.05, playIntensity: 0.18 },
        renderer: { toneMappingExposure: 0.45 },
        post: { enabled: true, effects: { godRays: { enabled: true, weight: 0.75, lightActorId: 'sun_1' } } },
        unsupported: [],
      },
      executeCommand: (command) => history.execute(command),
    });
    expect(status).toMatch(/Applied/);
    expect(world.renderer.toneMappingExposure).toBe(0.45);
    expect(world.ambient.playIntensity).toBe(0.18);
    expect(world.postProcessing.effects.godRays.enabled).toBe(true);
    expect(world.postProcessing.effects.bloom.intensity).toBe(beforeBloom);
    expect(history.undo()).toBeTruthy();
    expect(world.renderer.toneMappingExposure).toBe(beforeExposure);
    expect(world.postProcessing.effects.godRays.enabled).toBe(false);
    expect(history.redo()).toBeTruthy();
    expect(world.renderer.toneMappingExposure).toBe(0.45);

    const idle = applyWorldAiPatch({
      world,
      patch: { renderer: { toneMappingExposure: 0.45 }, unsupported: ['Move the sun'] },
      executeCommand: (command) => history.execute(command),
    });
    expect(idle).toMatch(/No World Settings changed/);
    expect(idle).toMatch(/Move the sun/);
    expect(history.undo()).toBeTruthy();
    expect(world.renderer.toneMappingExposure).toBe(beforeExposure);
  });
});
