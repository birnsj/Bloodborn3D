import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  DEFAULT_EDIT_QUALITY,
  DEFAULT_PLAY_QUALITY,
  RENDER_QUALITY_IDS,
  RENDER_QUALITY_PRESETS,
  applyQualityToPostProcessing,
  normalizeRenderQualityId,
  resolveRenderQuality,
} from '../core/renderQuality.js';
import {
  DEFAULT_GAME_SETTINGS,
  mergeGameSettings,
  normalizeGameSettings,
} from '../core/gameSettings.js';
import { applyShadowMapCap, createThreeLightFromComponent } from '../runtime/createThreeLight.js';
import { RenderQualityMethods } from '../runtime/sceneView/renderQuality.js';
import {
  createThreeEnvironmentFromComponent,
  tickEnvironmentVisuals,
  ONCE_PROBE_WARMUP_TICKS,
} from '../runtime/createThreeEnvironment.js';
import { resolvePlayerQuality } from '../player/resolvePlayerQuality.js';
import { normalizePostProcessing } from '../core/postprocessing/postProcessingState.js';

describe('render quality presets', () => {
  it('has the four presets in order, each with every budget', () => {
    expect(RENDER_QUALITY_IDS).toEqual(['low', 'medium', 'high', 'ultra']);
    for (const id of RENDER_QUALITY_IDS) {
      const b = RENDER_QUALITY_PRESETS[id];
      expect(b.id).toBe(id);
      for (const key of [
        'pixelRatioCap', 'shadowMapMax', 'planarMax', 'planarRtMax', 'planarScale', 'planarMinInterval',
        'ssrScale', 'realtimeProbeCaptures', 'multisamplingMax', 'particleMax', 'particleEmitterMax',
        'volumetricStepsMax',
      ]) {
        expect(Number.isFinite(b[key]), `${id}.${key}`).toBe(true);
      }
    }
  });

  it('never lowers a budget as quality goes up', () => {
    const keys = [
      'pixelRatioCap', 'shadowMapMax', 'planarMax', 'planarRtMax', 'planarScale',
      'ssrScale', 'realtimeProbeCaptures', 'multisamplingMax', 'particleMax', 'particleEmitterMax',
      'volumetricStepsMax',
    ];
    for (let i = 1; i < RENDER_QUALITY_IDS.length; i += 1) {
      const lower = RENDER_QUALITY_PRESETS[RENDER_QUALITY_IDS[i - 1]];
      const higher = RENDER_QUALITY_PRESETS[RENDER_QUALITY_IDS[i]];
      for (const key of keys) expect(higher[key], key).toBeGreaterThanOrEqual(lower[key]);
    }
  });

  it('redraws planar reflections no more often as quality drops, and High/Ultra redraw every frame', () => {
    const intervals = RENDER_QUALITY_IDS.map((id) => RENDER_QUALITY_PRESETS[id].planarMinInterval);
    for (let i = 1; i < intervals.length; i += 1) expect(intervals[i]).toBeLessThanOrEqual(intervals[i - 1]);
    expect(RENDER_QUALITY_PRESETS.high.planarMinInterval).toBe(1);
    expect(RENDER_QUALITY_PRESETS.ultra.planarMinInterval).toBe(1);
  });

  it('keeps today\'s budgets: High is the old Play budget and Ultra the old editor budget', () => {
    const high = RENDER_QUALITY_PRESETS.high;
    expect([high.planarMax, high.planarRtMax, high.planarScale]).toEqual([3, 512, 0.25]);
    const ultra = RENDER_QUALITY_PRESETS.ultra;
    expect([ultra.planarMax, ultra.planarRtMax, ultra.planarScale]).toEqual([6, 1024, 0.5]);
    expect(high.ssrScale).toBe(1);
    expect(ultra.ssrScale).toBe(1);
    expect(RENDER_QUALITY_PRESETS.low.volumetricStepsMax).toBe(8);
    expect(RENDER_QUALITY_PRESETS.medium.volumetricStepsMax).toBe(12);
    expect(high.volumetricStepsMax).toBe(16);
    expect(ultra.volumetricStepsMax).toBe(16);
  });

  it('is frozen so a caller cannot edit a preset', () => {
    expect(Object.isFrozen(RENDER_QUALITY_PRESETS)).toBe(true);
    expect(Object.isFrozen(RENDER_QUALITY_PRESETS.low)).toBe(true);
  });

  it('resolves a missing or unknown id to Ultra while editing and High in Play', () => {
    expect(resolveRenderQuality(null, { editMode: true }).id).toBe(DEFAULT_EDIT_QUALITY);
    expect(resolveRenderQuality(undefined, { editMode: false }).id).toBe(DEFAULT_PLAY_QUALITY);
    expect(resolveRenderQuality('nonsense', { editMode: false }).id).toBe('high');
    expect(resolveRenderQuality('LOW', { editMode: true }).id).toBe('low');
  });

  it('normalises ids and rejects unknown ones', () => {
    expect(normalizeRenderQualityId(' Medium ')).toBe('medium');
    expect(normalizeRenderQualityId('')).toBeNull();
    expect(normalizeRenderQualityId('max')).toBeNull();
    expect(normalizeRenderQualityId(null)).toBeNull();
  });
});

describe('Game Settings default quality', () => {
  it('is unset by default and ignores invalid values', () => {
    expect(DEFAULT_GAME_SETTINGS.defaultQuality).toBeNull();
    expect(normalizeGameSettings({ defaultQuality: 'ultra' }).defaultQuality).toBe('ultra');
    expect(normalizeGameSettings({ defaultQuality: 'bogus' }).defaultQuality).toBeNull();
    expect(normalizeGameSettings({ startingMap: 'a' }).defaultQuality).toBeNull();
  });

  it('merges a quality patch without disturbing the Starting Map, and can clear it', () => {
    const base = normalizeGameSettings({ startingMap: 'test-room', defaultQuality: 'low' });
    const changed = mergeGameSettings(base, { defaultQuality: 'medium' });
    expect(changed.defaultQuality).toBe('medium');
    expect(changed.startingMap).toBe(base.startingMap);
    expect(mergeGameSettings(changed, { defaultQuality: null }).defaultQuality).toBeNull();
    expect(mergeGameSettings(changed, { startingMap: 'other' }).defaultQuality).toBe('medium');
  });
});

describe('player quality resolution', () => {
  const settingsWith = (defaultQuality) => vi.fn(async () => ({ startingMap: 'a', defaultQuality }));

  it('prefers ?quality= over the project default', async () => {
    const q = await resolvePlayerQuality({ search: '?level=a&quality=low', fetchJson: settingsWith('ultra') });
    expect(q).toBe('low');
  });

  it('uses the project Default Quality when the URL has none', async () => {
    expect(await resolvePlayerQuality({ search: '', fetchJson: settingsWith('medium') })).toBe('medium');
  });

  it('ignores an invalid ?quality= and falls back to the project default', async () => {
    expect(await resolvePlayerQuality({ search: '?quality=max', fetchJson: settingsWith('low') })).toBe('low');
  });

  it('returns null (engine default) when nothing is set or settings cannot be read', async () => {
    expect(await resolvePlayerQuality({ search: '', fetchJson: settingsWith(null) })).toBeNull();
    const failing = vi.fn(async () => { throw new Error('network down'); });
    expect(await resolvePlayerQuality({ search: '', fetchJson: failing })).toBeNull();
  });
});

describe('quality never mutates authored data', () => {
  it('post-processing: SSR off and multisampling lowered only in the copy', () => {
    const authored = normalizePostProcessing({
      enabled: true,
      multisampling: 8,
      effects: { ssr: { enabled: true } },
    });
    const snapshot = JSON.stringify(authored);
    const low = applyQualityToPostProcessing(authored, RENDER_QUALITY_PRESETS.low);
    expect(low.effects.ssr.enabled).toBe(false);
    expect(low.multisampling).toBe(0);
    expect(JSON.stringify(authored)).toBe(snapshot);

    const medium = applyQualityToPostProcessing(authored, RENDER_QUALITY_PRESETS.medium);
    expect(medium.effects.ssr.enabled).toBe(true);
    expect(medium.multisampling).toBe(2);

    // Nothing to change: the same object comes back.
    expect(applyQualityToPostProcessing(authored, RENDER_QUALITY_PRESETS.ultra)).toBe(authored);
  });

  it('never raises multisampling above what the level asks for', () => {
    const authored = normalizePostProcessing({ enabled: true, multisampling: 2 });
    expect(applyQualityToPostProcessing(authored, RENDER_QUALITY_PRESETS.ultra).multisampling).toBe(2);
  });

  it('shadow maps: the live size is clamped, the authored size is kept and restored', async () => {
    const comp = { lightType: 'spot', castShadow: true, shadowMapSize: 4096 };
    const built = await createThreeLightFromComponent(comp, { maxShadowMapSize: 1024 });
    const light = built.light;
    expect(light.shadow.mapSize.x).toBe(1024);
    expect(light.userData.bbShadowMapSizeAuthored).toBe(4096);

    expect(applyShadowMapCap(light, 512)).toBe(true);
    expect(light.shadow.mapSize.x).toBe(512);
    expect(applyShadowMapCap(light, 512)).toBe(false);
    expect(applyShadowMapCap(light, 8192)).toBe(true);
    expect(light.shadow.mapSize.x).toBe(4096);
    built.dispose?.();
  });

  it('a smaller authored shadow map is never enlarged by a higher cap', async () => {
    const built = await createThreeLightFromComponent(
      { lightType: 'point', castShadow: true, shadowMapSize: 512 },
      { maxShadowMapSize: 8192 },
    );
    expect(built.light.shadow.mapSize.x).toBe(512);
    built.dispose?.();
  });
});

describe('SceneView render quality', () => {
  function fakeView(editMode) {
    const view = Object.create(RenderQualityMethods.prototype);
    Object.assign(view, {
      editMode,
      ownsRenderer: true,
      scene: new THREE.Scene(),
      renderer: { setPixelRatio: vi.fn(), shadowMap: { needsUpdate: false } },
      _applyOutputPixelRatio: vi.fn(),
      _size: { width: 0, height: 0 },
      postProcessingController: { setQualityBudget: vi.fn(), setSize: vi.fn() },
    });
    return view;
  }

  it('follows the mode default until a preset is chosen', () => {
    const view = fakeView(true);
    expect(view.getRenderQualityBudget().id).toBe('ultra');
    view.editMode = false;
    expect(view.getRenderQualityBudget().id).toBe('high');
    view.setRenderQuality('low');
    expect(view.getRenderQualityBudget().id).toBe('low');
    view.editMode = true;
    expect(view.getRenderQualityBudget().id).toBe('low');
    view.setRenderQuality(null);
    expect(view.getRenderQualityBudget().id).toBe('ultra');
  });

  it('pushes the post-processing budget and re-clamps existing lights when the preset changes', async () => {
    const view = fakeView(false);
    const built = await createThreeLightFromComponent(
      { lightType: 'spot', castShadow: true, shadowMapSize: 4096 },
      { maxShadowMapSize: 4096 },
    );
    view.scene.add(built.light);
    view.setRenderQuality('low');
    expect(view.postProcessingController.setQualityBudget).toHaveBeenLastCalledWith({
      ssrScale: 0,
      multisamplingMax: 0,
    });
    expect(built.light.shadow.mapSize.x).toBe(512);
    expect(view.renderer.shadowMap.needsUpdate).toBe(true);
    expect(view._applyOutputPixelRatio).toHaveBeenCalled();

    view.setRenderQuality('high');
    expect(built.light.shadow.mapSize.x).toBe(4096);
    built.dispose?.();
  });

  it('does no work when the budget has not changed', () => {
    const view = fakeView(false);
    view._syncRenderQuality();
    view.postProcessingController.setQualityBudget.mockClear();
    view._syncRenderQuality();
    expect(view.postProcessingController.setQualityBudget).not.toHaveBeenCalled();
  });

  it('turns the budget into planar reflector options', () => {
    const view = fakeView(false);
    view.setRenderQuality('medium');
    expect(view._planarQualityOptions()).toEqual({
      maxCount: 2, maxRtSize: 512, qualityScale: 0.2, minUpdateInterval: 2,
    });
    view.setRenderQuality('low');
    expect(view._planarQualityOptions().maxCount).toBe(0);
  });
});

describe('realtime probes under a zero capture budget', () => {
  it('capture once and then hold, instead of never capturing', async () => {
    const built = await createThreeEnvironmentFromComponent({
      envType: 'reflectionProbe',
      width: 100,
      influenceRadius: 200,
      textureResolution: 128,
      updateMode: 'realtime',
      color: '#ffffff',
    });
    const cam = built.root.children.find((c) => c.type === 'CubeCamera');
    cam.update = vi.fn();
    const scene = new THREE.Scene();
    scene.add(built.root);
    for (let i = 0; i < ONCE_PROBE_WARMUP_TICKS + 40; i += 1) {
      tickEnvironmentVisuals(scene, 0, { renderer: {}, maxRealtimeProbeCaptures: 0 });
    }
    expect(cam.update).toHaveBeenCalledTimes(1);
    expect(built.root.userData.bbProbeReady).toBe(true);
    built.dispose();
  });
});
