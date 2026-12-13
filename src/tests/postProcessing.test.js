import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { SetWorldPostProcessingCommand } from '../editor/history/commands.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';
import {
  EFFECT_CATEGORIES,
  EFFECT_DEFINITIONS,
  EFFECT_ORDER,
  effectInputsReady,
} from '../runtime/postprocessing/effectRegistry.js';
import {
  DEFAULT_POST_PROCESSING,
  mergePostProcessing,
  normalizePostProcessing,
  resetAllPostProcessing,
  resetEffectInPostProcessing,
} from '../runtime/postprocessing/postProcessingState.js';
import {
  BUILTIN_POST_PROCESSING_PRESETS,
  getBuiltinPreset,
} from '../runtime/postprocessing/presets.js';
import { needsComposerPipeline } from '../runtime/postprocessing/PostProcessingController.js';
import * as PP from 'postprocessing';

describe('postProcessing normalize + serialize', () => {
  it('defaults to disabled and preserves look for missing field', () => {
    const n = normalizePostProcessing(null);
    expect(n.enabled).toBe(false);
    expect(n.exposure).toBe(0.95);
    expect(n.effects.toneMapping.enabled).toBe(true);
    expect(n.effects.bloom.enabled).toBe(false);
  });

  it('round-trips through level JSON', () => {
    const world = new World({ name: 'PP Test' });
    world.postProcessing = mergePostProcessing(world.postProcessing, {
      enabled: true,
      exposure: 1.1,
      effects: {
        bloom: { enabled: true, intensity: 0.7 },
        vignette: { enabled: true, darkness: 0.6 },
      },
    });
    const data = serializeLevel(world);
    expect(data.postProcessing.enabled).toBe(true);
    expect(data.postProcessing.effects.bloom.intensity).toBeCloseTo(0.7);

    const loaded = deserializeLevel(data, { validateGeometry: false });
    expect(loaded.postProcessing.enabled).toBe(true);
    expect(loaded.postProcessing.effects.bloom.enabled).toBe(true);
    expect(loaded.postProcessing.effects.vignette.darkness).toBeCloseTo(0.6);
  });

  it('loads legacy levels without postProcessing as disabled defaults', () => {
    const world = deserializeLevel({
      schemaVersion: 2,
      name: 'Legacy',
      mapMode: 'additive',
      actors: [],
    }, { validateGeometry: false });
    expect(world.postProcessing.enabled).toBe(false);
    expect(world.postProcessing).toEqual(normalizePostProcessing(DEFAULT_POST_PROCESSING));
  });

  it('mutually excludes FXAA and SMAA', () => {
    const both = mergePostProcessing(null, {
      effects: {
        fxaa: { enabled: true },
        smaa: { enabled: true },
      },
    });
    expect(both.effects.smaa.enabled).toBe(true);
    expect(both.effects.fxaa.enabled).toBe(false);

    const preferFxaa = mergePostProcessing(both, {
      effects: { fxaa: { enabled: true } },
    });
    expect(preferFxaa.effects.fxaa.enabled).toBe(true);
    expect(preferFxaa.effects.smaa.enabled).toBe(false);
  });

  it('resets individual and all effects', () => {
    const dirty = mergePostProcessing(null, {
      enabled: true,
      effects: { bloom: { enabled: true, intensity: 3 } },
    });
    const one = resetEffectInPostProcessing(dirty, 'bloom');
    expect(one.effects.bloom.enabled).toBe(false);
    expect(one.enabled).toBe(true);
    const all = resetAllPostProcessing();
    expect(all.enabled).toBe(false);
  });
});

describe('postProcessing effect registry', () => {
  it('covers every ordered effect with a library class export (skips custom)', () => {
    for (const id of EFFECT_ORDER) {
      const def = EFFECT_DEFINITIONS[id];
      expect(def, id).toBeTruthy();
      if (def.custom) {
        expect(def.libraryClass, id).toBeUndefined();
        continue;
      }
      expect(PP[def.libraryClass], def.libraryClass).toBeTypeOf('function');
    }
  });

  it('registers SSR as a custom lighting effect with reflective gates', () => {
    expect(EFFECT_ORDER).toContain('ssr');
    expect(EFFECT_ORDER.indexOf('ssr')).toBeGreaterThan(EFFECT_ORDER.indexOf('ssao'));
    const def = EFFECT_DEFINITIONS.ssr;
    expect(def.custom).toBe(true);
    expect(def.category).toBe('lighting');
    expect(def.defaults.enabled).toBe(false);
    expect(def.defaults.maxRoughness).toBeCloseTo(0.3);
    expect(def.defaults.opacity).toBeCloseTo(0.35);
    // Runtime scene is meters (eu → m at the engine boundary).
    expect(def.defaults.maxDistance).toBe(40);
    expect(def.defaults.thickness).toBeCloseTo(0.18);
    expect(def.defaults.fresnel).toBe(true);
    expect(def.defaults.infiniteThick).toBe(false);
    expect(def.params.map((p) => p.key)).toEqual(
      expect.arrayContaining([
        'opacity', 'maxDistance', 'thickness', 'maxRoughness', 'bouncing', 'fresnel', 'infiniteThick',
      ]),
    );
  });

  it('gates input-backed effects until requirements are met', () => {
    expect(effectInputsReady('bloom', { enabled: true })).toBe(true);
    expect(effectInputsReady('ssr', { enabled: true })).toBe(true);
    expect(effectInputsReady('selectiveBloom', { enabled: true, actorIds: [] })).toBe(false);
    expect(effectInputsReady('selectiveBloom', { enabled: true, actorIds: ['a'] })).toBe(true);
    expect(effectInputsReady('godRays', { lightActorId: null })).toBe(false);
    expect(effectInputsReady('lut', { textureAssetId: 'tex_1' })).toBe(true);
    expect(effectInputsReady('shockWave', { epicenter: { x: 0, y: 1, z: 0 } })).toBe(true);
  });
});

describe('needsComposerPipeline', () => {
  it('stays off for enable + default ACES tone mapping only', () => {
    expect(needsComposerPipeline({ enabled: true })).toBe(false);
    expect(needsComposerPipeline(normalizePostProcessing({ enabled: true }))).toBe(false);
  });

  it('engages for SSR alone (with master enabled)', () => {
    expect(needsComposerPipeline(mergePostProcessing(null, {
      enabled: true,
      effects: { ssr: { enabled: true } },
    }))).toBe(true);
  });

  it('turns on for bloom, but never for tone mapping (World Settings owns it)', () => {
    expect(needsComposerPipeline(mergePostProcessing(null, {
      enabled: true,
      effects: { bloom: { enabled: true } },
    }))).toBe(true);
    expect(needsComposerPipeline(mergePostProcessing(null, {
      enabled: true,
      effects: { toneMapping: { enabled: true, mode: 'REINHARD' } },
    }))).toBe(false);
  });

  it('ignores input-gated effects until ready', () => {
    expect(needsComposerPipeline(mergePostProcessing(null, {
      enabled: true,
      effects: { selectiveBloom: { enabled: true, actorIds: [] } },
    }))).toBe(false);
  });
});

describe('postProcessing presets', () => {
  it('ships required builtin presets', () => {
    const ids = BUILTIN_POST_PROCESSING_PRESETS.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining([
      'default-disabled',
      'gothic-interior',
      'dark-horror',
      'cinematic',
      'retro-horror',
    ]));
    expect(getBuiltinPreset('gothic-interior').settings.enabled).toBe(true);
    expect(getBuiltinPreset('default-disabled').settings.enabled).toBe(false);
  });
});

describe('SetWorldPostProcessingCommand', () => {
  it('undoes and redoes map post-processing', () => {
    const world = new World({ name: 'Cmd' });
    const applied = [];
    const before = normalizePostProcessing(world.postProcessing);
    const after = mergePostProcessing(before, {
      enabled: true,
      effects: { noise: { enabled: true, opacity: 0.4 } },
    });
    const history = new HistoryStack();
    history.execute(new SetWorldPostProcessingCommand({
      world,
      before,
      after,
      onApply: (s) => applied.push(structuredClone(s)),
    }));
    expect(world.postProcessing.enabled).toBe(true);
    expect(world.postProcessing.effects.noise.opacity).toBeCloseTo(0.4);

    history.undo();
    expect(world.postProcessing.enabled).toBe(false);
    history.redo();
    expect(world.postProcessing.enabled).toBe(true);
    expect(applied.length).toBeGreaterThanOrEqual(3);
  });
});

describe('SSR custom pass wiring (source contract)', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const controllerSrc = readFileSync(join(root, 'runtime/postprocessing/PostProcessingController.js'), 'utf8');
  const ssrPassSrc = readFileSync(join(root, 'runtime/postprocessing/SSRPass.js'), 'utf8');

  it('lists SSR under lighting categories', () => {
    const lighting = EFFECT_CATEGORIES.find((c) => c.id === 'lighting');
    expect(lighting?.effectIds).toContain('ssr');
  });

  it('normalizes SSR defaults into post-processing state', () => {
    const n = normalizePostProcessing({ enabled: true, effects: { ssr: { enabled: true, opacity: 0.8 } } });
    expect(n.effects.ssr.enabled).toBe(true);
    expect(n.effects.ssr.opacity).toBeCloseTo(0.8);
    expect(n.effects.ssr.maxRoughness).toBeCloseTo(0.3);
    expect(n.effects.ssr.maxDistance).toBe(40);
    expect(n.effects.ssr.thickness).toBeCloseTo(0.18);
    expect(n.effects.ssr.fresnel).toBe(true);
    expect(n.effects.ssr.infiniteThick).toBe(false);
    expect(n.effects.ssr.bouncing).toBe(false);
  });

  it('soft-migrates mistaken editor-unit SSR defaults back to meters', () => {
    const n = normalizePostProcessing({
      enabled: true,
      effects: { ssr: { enabled: true, maxDistance: 18000, thickness: 1.8 } },
    });
    expect(n.effects.ssr.maxDistance).toBe(40);
    expect(n.effects.ssr.thickness).toBeCloseTo(0.18);
  });

  it('controller rebuild inserts SSRPass and gates selects on roughness only', () => {
    expect(controllerSrc).toMatch(/import \{ SSRPass \} from '\.\/SSRPass\.js'/);
    expect(controllerSrc).toMatch(/new SSRPass\(/);
    expect(controllerSrc).toMatch(/composer\.addPass\(ssrPass\)/);
    // No per-material "Reflective" opt-in: eligibility is the roughness gate.
    expect(controllerSrc).not.toMatch(/bbReflective/);
    expect(controllerSrc).toMatch(/maxRoughness/);
    expect(controllerSrc).toMatch(/_refreshSsrSelects/);
    // Whole-mesh SSR must not let one glossy face poison a multi-material wall.
    expect(controllerSrc).toMatch(/glossy\.length < reflective\.length/);
    expect(controllerSrc).toMatch(/id === 'ssr' \|\| EFFECT_DEFINITIONS\[id\]\?\.custom/);
  });

  it('SSRPass adapts Three shaders to the pmndrs Pass contract', () => {
    expect(ssrPassSrc).toMatch(/from 'postprocessing'/);
    expect(ssrPassSrc).toMatch(/extends Pass/);
    expect(ssrPassSrc).toMatch(/render\(renderer, inputBuffer, outputBuffer\)/);
    expect(ssrPassSrc).toMatch(/SSRShader/);
    expect(ssrPassSrc).toMatch(/selects/);
    expect(ssrPassSrc).toMatch(/dispose\(\)/);
  });
});
