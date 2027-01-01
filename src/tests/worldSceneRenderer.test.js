import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  World,
  DEFAULT_WORLD_SCENE,
  DEFAULT_WORLD_RENDERER,
  normalizeWorldScene,
  normalizeWorldFog,
  normalizeWorldRenderer,
  fogDriftFactor,
} from '../core/World.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { SceneView } from '../runtime/SceneView.js';

describe('normalizeWorldScene / fog', () => {
  it('returns defaults for null / invalid', () => {
    expect(normalizeWorldScene(null)).toEqual({
      background: DEFAULT_WORLD_SCENE.background,
      backgroundIntensity: DEFAULT_WORLD_SCENE.backgroundIntensity,
      backgroundBlurriness: DEFAULT_WORLD_SCENE.backgroundBlurriness,
      backgroundType: DEFAULT_WORLD_SCENE.backgroundType,
      backgroundRotation: { ...DEFAULT_WORLD_SCENE.backgroundRotation },
      environmentAssetId: null,
      skyboxAssetId: null,
      skyboxRotation: 0,
      skyboxOffset: 0,
      skyboxSkyOffset: 0,
      skyboxTopFade: DEFAULT_WORLD_SCENE.skyboxTopFade,
      skyboxBottomFade: DEFAULT_WORLD_SCENE.skyboxBottomFade,
      environmentIntensity: DEFAULT_WORLD_SCENE.environmentIntensity,
      environmentRotation: { ...DEFAULT_WORLD_SCENE.environmentRotation },
      lightProbeEnabled: false,
      lightProbeIntensity: DEFAULT_WORLD_SCENE.lightProbeIntensity,
      sky: { ...DEFAULT_WORLD_SCENE.sky },
      groundedSkybox: { ...DEFAULT_WORLD_SCENE.groundedSkybox },
      fog: { ...DEFAULT_WORLD_SCENE.fog },
    });
    expect(DEFAULT_WORLD_SCENE.fog.near).toBe(100);
    expect(DEFAULT_WORLD_SCENE.fog.far).toBe(1500);
    expect(normalizeWorldFog({ type: 'nope', near: -5, far: 2, density: -1 })).toMatchObject({
      type: 'none',
      color: DEFAULT_WORLD_SCENE.fog.color,
      near: 0,
      far: 2,
      density: 0,
      drift: true,
      mist: false,
      noise: false,
      volumetric: false,
    });
  });

  it('normalizes environment / sky / background type fields', () => {
    const s = normalizeWorldScene({
      backgroundType: 'sky',
      environmentAssetId: 'tex_batch1_studio',
      environmentIntensity: -2,
      environmentRotation: { y: 45 },
      lightProbeEnabled: true,
      sky: { turbidity: 99, elevation: 15 },
      groundedSkybox: { enabled: true, height: 0.01, radius: 50 },
    });
    expect(s.backgroundType).toBe('sky');
    expect(s.environmentAssetId).toBe('tex_batch1_studio');
    expect(s.environmentIntensity).toBe(0);
    expect(s.environmentRotation).toEqual({ x: 0, y: 45, z: 0 });
    expect(s.lightProbeEnabled).toBe(true);
    expect(s.sky.turbidity).toBe(20);
    expect(s.sky.elevation).toBe(15);
    expect(s.groundedSkybox).toEqual({ enabled: true, height: 0.1, radius: 50 });
  });

  it('clamps atmosphere mist / noise / volumetric fields', () => {
    const fog = normalizeWorldFog({
      mist: true,
      mistCount: 99999,
      mistOpacity: 2,
      noise: true,
      noiseScale: 0.01,
      noiseOpacity: 2,
      noiseContrast: 9,
      noiseCoverage: -1,
      noiseSheetSize: 1,
      noiseFollowLag: 8,
      volumetric: true,
      volumetricSteps: 12,
      volumetricExtent: 0.5,
      volumetricLight: true,
      volumetricLightIntensity: 9,
    });
    expect(fog.mist).toBe(true);
    expect(fog.mistCount).toBe(4000);
    expect(fog.mistOpacity).toBe(1);
    expect(fog.noiseScale).toBe(0.05);
    expect(fog.noiseOpacity).toBe(1);
    expect(fog.noiseContrast).toBe(4);
    expect(fog.noiseCoverage).toBe(0);
    expect(fog.noiseSheetSize).toBe(4);
    expect(fog.noiseFollowLag).toBe(2);
    expect(normalizeWorldFog({ noise: true }).noiseOpacity).toBe(0.74);
    expect(normalizeWorldFog({ noise: true }).noiseContrast).toBe(2.35);
    expect(normalizeWorldFog({ noise: true }).noiseCoverage).toBe(0.5);
    expect(normalizeWorldFog({ noise: true }).noiseSheetSize).toBe(16);
    expect(normalizeWorldFog({ noise: true }).noiseFollowLag).toBe(0.29);
    expect(fog.volumetric).toBe(true);
    expect(fog.volumetricSteps).toBe(12);
    expect(fog.volumetricExtent).toBe(1);
    expect(fog.volumetricLight).toBe(true);
    expect(fog.volumetricLightIntensity).toBe(4);
    expect(normalizeWorldFog({}).volumetricLight).toBe(false);
    expect(normalizeWorldFog({}).volumetricLightIntensity).toBe(1);
  });

  it('migrates first-pass meter fog defaults to room-scale editor units', () => {
    const fog = normalizeWorldScene({
      fog: { type: 'linear', color: '#0e1218', near: 10, far: 100, density: 0.02 },
    }).fog;
    expect(fog.near).toBe(100);
    expect(fog.far).toBe(1500);
    expect(fog.density).toBe(0.05);
    expect(fog.color).toBe('#6a7380');
  });

  it('fogDriftFactor stays near 1 and respects drift off', () => {
    expect(fogDriftFactor(1.5, { drift: false, driftAmount: 0.5 })).toBe(1);
    expect(fogDriftFactor(0, { drift: true, driftSpeed: 0.12, driftAmount: 0.22 })).toBe(1);
    const a = fogDriftFactor(8, { drift: true, driftSpeed: 0.12, driftAmount: 0.22 });
    expect(a).toBeGreaterThan(0.7);
    expect(a).toBeLessThan(1.3);
  });

  it('clamps blurriness and swaps far below near', () => {
    const s = normalizeWorldScene({
      background: '#AABBCC',
      backgroundIntensity: 2.5,
      backgroundBlurriness: 3,
      fog: { type: 'linear', color: '#112233', near: 50, far: 10, density: 0.5 },
    });
    expect(s.background).toBe('#aabbcc');
    expect(s.backgroundIntensity).toBe(2.5);
    expect(s.backgroundBlurriness).toBe(1);
    expect(s.fog).toMatchObject({
      type: 'linear',
      color: '#112233',
      near: 50,
      far: 50,
      density: 0.5,
      drift: true,
      mist: false,
      volumetric: false,
    });
  });
});

describe('normalizeWorldRenderer', () => {
  it('falls back unknown tone mapping / shadow type', () => {
    expect(normalizeWorldRenderer({
      toneMapping: 'Fake',
      toneMappingExposure: -1,
      shadowMapEnabled: false,
      shadowMapType: 'Ultra',
    })).toEqual({
      toneMapping: DEFAULT_WORLD_RENDERER.toneMapping,
      toneMappingExposure: 0,
      shadowMapEnabled: false,
      shadowMapType: DEFAULT_WORLD_RENDERER.shadowMapType,
      outputColorSpace: DEFAULT_WORLD_RENDERER.outputColorSpace,
    });
  });

  it('accepts AgX and VSM and migrates PCFSoft → PCF', () => {
    expect(normalizeWorldRenderer({
      toneMapping: 'AgX',
      toneMappingExposure: 1.2,
      shadowMapEnabled: true,
      shadowMapType: 'VSM',
      outputColorSpace: 'srgb-linear',
    })).toEqual({
      toneMapping: 'AgX',
      toneMappingExposure: 1.2,
      shadowMapEnabled: true,
      shadowMapType: 'VSM',
      outputColorSpace: 'srgb-linear',
    });
    expect(normalizeWorldRenderer({ shadowMapType: 'PCFSoft' }).shadowMapType).toBe('PCF');
    expect(DEFAULT_WORLD_RENDERER.shadowMapType).toBe('PCF');
  });
});

describe('scene / renderer serialize round-trip', () => {
  it('preserves authored scene and renderer', () => {
    const world = new World({ name: 'Look' });
    world.scene = normalizeWorldScene({
      background: '#102030',
      backgroundIntensity: 1.5,
      backgroundBlurriness: 0.25,
      fog: { type: 'exp2', color: '#010203', density: 0.04 },
    });
    world.renderer = normalizeWorldRenderer({
      toneMapping: 'Reinhard',
      toneMappingExposure: 1.1,
      shadowMapEnabled: false,
      shadowMapType: 'Basic',
    });
    const json = serializeLevel(world);
    expect(json.scene).toEqual(world.scene);
    expect(json.renderer).toEqual(world.renderer);
    const restored = deserializeLevel(json);
    expect(restored.scene).toEqual(json.scene);
    expect(restored.renderer).toEqual(json.renderer);
  });

  it('defaults missing scene / renderer to SceneView hardcodes', () => {
    const world = new World({ name: 'Legacy', schemaVersion: 2 });
    const json = serializeLevel(world);
    delete json.scene;
    delete json.renderer;
    const restored = deserializeLevel({ ...json, schemaVersion: 2, actors: [] });
    expect(restored.scene).toEqual(normalizeWorldScene(null));
    expect(restored.renderer).toEqual(normalizeWorldRenderer(null));
  });
});

describe('SceneView applyWorldScene / applyWorldRenderer', () => {
  function makeView() {
    const view = Object.create(SceneView.prototype);
    // Built without the constructor, so set what the constructor sets: this view owns its renderer.
    view.ownsRenderer = true;
    view.scene = new THREE.Scene();
    view.scene.background = new THREE.Color(0x0e1218);
    view.viewportColors = { background: 0x0e1218 };
    view.renderer = {
      shadowMap: { enabled: true, type: THREE.PCFShadowMap },
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 0.95,
      outputColorSpace: THREE.SRGBColorSpace,
    };
    view._postProcessing = { enabled: false };
    view.postProcessingController = { isActive: false };
    view._worldScene = normalizeWorldScene(null);
    view._worldRenderer = normalizeWorldRenderer(null);
    view.worldEnvironment = {
      apply: (s) => {
        if (!(view.scene.background instanceof THREE.Color)) {
          view.scene.background = new THREE.Color(s.background);
        } else {
          view.scene.background.set(s.background);
        }
        view.scene.backgroundIntensity = s.backgroundIntensity;
        view.scene.backgroundBlurriness = s.backgroundType === 'environment'
          ? s.backgroundBlurriness
          : 0;
      },
    };
    view.applyWorldScene = SceneView.prototype.applyWorldScene;
    view.applyWorldRenderer = SceneView.prototype.applyWorldRenderer;
    view._syncSceneFromWorld = SceneView.prototype._syncSceneFromWorld;
    view._syncRendererFromWorld = SceneView.prototype._syncRendererFromWorld;
    view._toneMappingFromName = SceneView.prototype._toneMappingFromName;
    view._shadowMapTypeFromName = SceneView.prototype._shadowMapTypeFromName;
    view._outputColorSpaceFromName = SceneView.prototype._outputColorSpaceFromName;
    return view;
  }

  it('applies background and linear fog (editor units → meters)', () => {
    const view = makeView();
    view.applyWorldScene({
      background: '#ff00aa',
      backgroundIntensity: 2,
      backgroundBlurriness: 0.5,
      fog: { type: 'linear', color: '#00ff00', near: 500, far: 4000 },
    });
    expect(view.scene.background.getHexString()).toBe('ff00aa');
    expect(view.scene.backgroundIntensity).toBe(2);
    expect(view.scene.backgroundBlurriness).toBe(0);
    expect(view.scene.fog).toBeInstanceOf(THREE.Fog);
    expect(view.scene.fog.near).toBeCloseTo(5, 5);
    expect(view.scene.fog.far).toBeCloseTo(40, 5);
  });

  it('applies exp2 fog and clears fog for none', () => {
    const view = makeView();
    view.applyWorldScene({
      fog: { type: 'exp2', color: '#abcdef', density: 0.03 },
    });
    expect(view.scene.fog).toBeInstanceOf(THREE.FogExp2);
    expect(view.scene.fog.density).toBeCloseTo(0.03);
    view.applyWorldScene({ fog: { type: 'none' } });
    expect(view.scene.fog).toBeNull();
  });

  it('applies shadow map and tone mapping when PP inactive', () => {
    const view = makeView();
    view.applyWorldRenderer({
      toneMapping: 'Cineon',
      toneMappingExposure: 1.4,
      shadowMapEnabled: false,
      shadowMapType: 'VSM',
      outputColorSpace: 'srgb-linear',
    });
    expect(view.renderer.toneMapping).toBe(THREE.CineonToneMapping);
    expect(view.renderer.toneMappingExposure).toBe(1.4);
    expect(view.renderer.shadowMap.enabled).toBe(false);
    expect(view.renderer.shadowMap.type).toBe(THREE.VSMShadowMap);
    expect(view.renderer.outputColorSpace).toBe(THREE.LinearSRGBColorSpace);
  });

  it('a shared-renderer sky view leaves renderer look and post-processing to its owner', () => {
    const view = makeView();
    view.ownsRenderer = false;
    view.applyWorldRenderer({
      toneMapping: 'Cineon',
      toneMappingExposure: 1.4,
      shadowMapEnabled: false,
      shadowMapType: 'VSM',
      outputColorSpace: 'srgb-linear',
    });
    view.applyPostProcessing({ enabled: true });
    expect(view.renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(view.renderer.toneMappingExposure).toBe(0.95);
    expect(view.renderer.shadowMap.enabled).toBe(true);
    expect(view.renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
    expect(view.renderer.outputColorSpace).toBe(THREE.SRGBColorSpace);
    expect(view._postProcessing).toEqual({ enabled: false });
  });

  it('skips tone mapping when post-processing is active', () => {
    const view = makeView();
    view._postProcessing = { enabled: true };
    view.postProcessingController = { isActive: true };
    view.renderer.toneMapping = THREE.NoToneMapping;
    view.renderer.toneMappingExposure = 0.5;
    view.applyWorldRenderer({
      toneMapping: 'ACESFilmic',
      toneMappingExposure: 2,
      shadowMapEnabled: true,
      shadowMapType: 'PCF',
    });
    expect(view.renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(view.renderer.toneMappingExposure).toBe(0.5);
    expect(view.renderer.shadowMap.enabled).toBe(true);
    expect(view.renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
  });

  it('applies world tone mapping when a post-processing draw falls back', () => {
    const src = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../runtime/sceneView/sceneSettings.js'),
      'utf8',
    );
    expect(src).toContain('post-processing render failed');
    expect(src).toContain('must apply the world operator itself');
    expect(src).toContain('renderer.toneMapping = this._toneMappingFromName(r.toneMapping)');
  });

  it('setViewportColors no longer overwrites scene background', () => {
    const view = makeView();
    view.applyWorldScene = SceneView.prototype.applyWorldScene;
    view.setViewportColors = SceneView.prototype.setViewportColors;
    view.editMode = false;
    view.selectedActorIds = [];
    view._actorMeshes = new Map();
    view.setGridSize = vi.fn();
    view._applySubtractColorsToMeshes = vi.fn();
    view.setSelection = vi.fn();

    view.applyWorldScene({ background: '#112233' });
    view.setViewportColors({ background: 0xff0000, selection: 0x00ff00 });
    expect(view.scene.background.getHexString()).toBe('112233');
    expect(view.viewportColors.selection).toBe(0x00ff00);
  });

  it('hides the construction grid without hiding other editor overlays', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = false;
    view.showGrid = true;
    view.gridHelper = { visible: true };
    view.setGridVisible = SceneView.prototype.setGridVisible;
    view._applyGridVisibility = SceneView.prototype._applyGridVisibility;
    view._showEditorOverlays = SceneView.prototype._showEditorOverlays;

    view.setGridVisible(false);
    expect(view.gridHelper.visible).toBe(false);
    view.setGridVisible(true);
    expect(view.gridHelper.visible).toBe(true);

    view.gameView = true;
    view.setGridVisible(true);
    expect(view.showGrid).toBe(true);
    expect(view.gridHelper.visible).toBe(true);
    view.editMode = false;
    view.setGridVisible(true);
    expect(view.gridHelper.visible).toBe(false);
  });
});
