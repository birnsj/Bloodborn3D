import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import {
  PostProcessingController,
  needsComposerPipeline,
} from '../../runtime/postprocessing/PostProcessingController.js';
import { particleSystemDraftFingerprint } from '../../particles/ParticleSystemDefinition.js';
import { createParticleEmitterVisual } from '../../runtime/particles/createParticleEmitterVisual.js';
import { createParticlePreviewPivot } from './particlePreviewPivot.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { DEFAULT_PREVIEW_SKY, isPreviewSkyNone } from '../materials/previewDisplayOptions.js';
import {
  applyWorldFogToScene,
  threeToneMappingFromWorldName,
} from '../preview/previewWorldLook.js';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';
import { createPreviewHost } from '../preview/previewHost.js';
import { createPreviewCameraRig } from '../preview/previewCameraRig.js';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';
import {
  resetParticlePreviewPane,
  withParticlePreviewHomes,
} from './particlePreviewViewport.js';

/**
 * Live WebGL Points preview of a particle system definition (V2 multi-emitter).
 * Same camera chrome as Characters / Mesh previews: Level-like navigation +
 * ViewHelper by default; classic LMB Orbit when `classicOrbit` is on; optional Sky Box.
 * Fog / PP toggles use the current level World Settings (like viewport chips).
 */
export function ParticlePreviewCanvas({
  definition = null,
  sky = DEFAULT_PREVIEW_SKY,
  skyRotation = 0,
  classicOrbit = false,
  showFloor = true,
  showPivot = false,
  showFog = false,
  showPostProcessing = false,
  worldFog = null,
  worldPostProcessing = null,
  worldRenderer = null,
  worldRevision = 0,
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const multiVp = usePreviewMultiViewport(PREVIEW_VIEWPORT_STORAGE.particles);
  const multiVpHost = multiVp.hostAccess;
  const particlePrefs = multiVp.prefs;
  const setParticlePrefs = multiVp.setPrefs;
  useEffect(() => {
    if (!particlePrefs) return;
    const next = withParticlePreviewHomes(particlePrefs);
    if (next !== particlePrefs) setParticlePrefs(next);
  }, [particlePrefs, setParticlePrefs]);
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const classicOrbitRef = useRef(Boolean(classicOrbit));
  const showFloorRef = useRef(showFloor !== false);
  const showPivotRef = useRef(showPivot === true);
  const showFogRef = useRef(showFog === true);
  const showPpRef = useRef(showPostProcessing === true);
  const worldFogRef = useRef(worldFog);
  const worldPostRef = useRef(worldPostProcessing);
  const worldRendererRef = useRef(worldRenderer);
  const { assetResolver } = useAssetBrowser();
  const defKey = particleSystemDraftFingerprint(definition);
  const definitionRef = useRef(definition);

  useEffect(() => {
    classicOrbitRef.current = Boolean(classicOrbit);
  }, [classicOrbit]);

  useEffect(() => {
    showFloorRef.current = showFloor !== false;
    apiRef.current?.setShowFloor?.(showFloor !== false);
  }, [showFloor]);

  useEffect(() => {
    showPivotRef.current = showPivot === true;
    apiRef.current?.setShowPivot?.(showPivot === true);
  }, [showPivot]);

  useEffect(() => {
    skyRef.current = sky;
    skyRotationRef.current = skyRotation;
    apiRef.current?.setSky?.(sky, skyRotation);
  }, [sky, skyRotation]);

  useEffect(() => {
    showFogRef.current = showFog === true;
    worldFogRef.current = worldFog;
    apiRef.current?.syncFog?.();
  }, [showFog, worldFog, worldRevision]);

  useEffect(() => {
    showPpRef.current = showPostProcessing === true;
    worldPostRef.current = worldPostProcessing;
    worldRendererRef.current = worldRenderer;
    apiRef.current?.syncPost?.();
  }, [showPostProcessing, worldPostProcessing, worldRenderer, worldRevision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1016');
    const preview = createPreviewHost({ canvas });
    const { renderer } = preview;
    preview.own(attachPreviewScaleMarks(scene));

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(1.8, 1.2, 2.6);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = false;
    controls.target.set(0, 0.45, 0);
    controls.update();
    preview.own(controls);

    const rig = createPreviewCameraRig({
      canvas,
      renderer,
      controls,
      camera,
      viewport: multiVpHost,
      getClassicOrbitWanted: () => classicOrbitRef.current,
      getFlySpeed: () => 2.5,
    });
    preview.own(rig);

    const ambient = new THREE.AmbientLight(0x445566, 0.4);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 0.85);
    key.position.set(2.5, 4, 2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8b8d0, 0.3);
    fill.position.set(-2, 2, -2.5);
    scene.add(fill);
    const unusedRim = { intensity: 0 };

    let skyHandle = null;
    let appliedSkyId = null;
    const setSky = (skyId, rotationDeg) => {
      const wantSkyId = skyId && !isPreviewSkyNone(skyId) ? skyId : null;
      if (wantSkyId !== appliedSkyId) {
        skyHandle?.dispose();
        skyHandle = wantSkyId ? applyPreviewSky(renderer, scene, wantSkyId) : null;
        appliedSkyId = wantSkyId;
      }
      if (skyHandle) {
        const degrees = skyHandle.rotated(rotationDeg);
        setPreviewSkyRotation(scene, degrees);
        applySkyLights({ ambient, key, fill, rim: unusedRim }, skyHandle.lighting, degrees);
        return;
      }
      scene.background = new THREE.Color('#0c1016');
      setPreviewSkyRotation(scene, 0);
      ambient.color.set(0x445566);
      ambient.intensity = 0.4;
      key.color.set(0xffffff);
      key.intensity = 0.85;
      key.position.set(2.5, 4, 2);
      fill.color.set(0xa8b8d0);
      fill.intensity = 0.3;
      fill.position.set(-2, 2, -2.5);
    };
    setSky(skyRef.current, skyRotationRef.current);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1a1f28,
        roughness: 0.95,
        metalness: 0,
        // Points depth-test at the particle centre. A stationary flipbook sits on y = 0,
        // so a floor that writes depth hides the whole sprite.
        depthWrite: false,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.visible = showFloorRef.current !== false;
    scene.add(ground);

    const setShowFloor = (on) => {
      ground.visible = on !== false;
    };

    const pivot = createParticlePreviewPivot();
    pivot.setVisible(showPivotRef.current === true);
    scene.add(pivot.root);
    const setShowPivot = (on) => {
      pivot.setVisible(on === true);
    };

    const syncFog = () => {
      applyWorldFogToScene(scene, worldFogRef.current, {
        enabled: showFogRef.current === true,
        previewFit: true,
      });
    };
    syncFog();

    const pp = new PostProcessingController({
      renderer,
      scene,
    });
    const syncPost = () => {
      const r = worldRendererRef.current || {};
      const tone = threeToneMappingFromWorldName(r.toneMapping);
      const exposure = Number.isFinite(Number(r.toneMappingExposure))
        ? Number(r.toneMappingExposure)
        : 1;
      pp.setWorldToneMapping(tone, exposure);
      if (showPpRef.current !== true) {
        pp.applySettings({ enabled: false });
        renderer.toneMapping = tone;
        renderer.toneMappingExposure = exposure;
        return;
      }
      const settings = worldPostRef.current || { enabled: false };
      pp.applySettings(settings);
      if (!needsComposerPipeline(settings) || !settings.enabled) {
        renderer.toneMapping = tone;
        renderer.toneMappingExposure = exposure;
      }
    };
    syncPost();

    let visual = null;
    let visualToken = 0;

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth || 1);
      const h = Math.max(1, canvas.clientHeight || 1);
      rig.resize(w, h);
      pp.setSize(w, h);
    };
    preview.observeResize(canvas, resize);

    const resolveTextureUrl = (id) => {
      const path = assetResolver?.getTextureUrl?.(id);
      return path || null;
    };

    const clearVisual = () => {
      if (!visual) return;
      scene.remove(visual.root);
      visual.dispose?.();
      visual = null;
    };

    // Rebuild only the particle visual. The camera, controls, and renderer stay
    // put so Generate / Re-roll and other draft edits keep the current view.
    const rebuildVisual = (nextDefinition) => {
      visualToken += 1;
      const token = visualToken;
      clearVisual();
      if (!nextDefinition) return;
      void (async () => {
        try {
          const built = await createParticleEmitterVisual(nextDefinition, {
            resolveTextureUrl,
            qualityId: 'ultra',
            editMode: true,
          });
          if (preview.disposed || token !== visualToken) {
            built.dispose?.();
            return;
          }
          visual = built;
          scene.add(built.root);
        } catch (err) {
          console.warn('[BloodBound] particle preview build failed', err);
        }
      })();
    };

    apiRef.current = { setSky, setShowFloor, setShowPivot, syncFog, syncPost, rebuildVisual };

    preview.own(() => {
      apiRef.current = null;
      visualToken += 1;
      clearVisual();
      ground.geometry.dispose();
      ground.material.dispose();
      scene.remove(pivot.root);
      pivot.dispose();
      skyHandle?.dispose();
      pp.dispose();
    });

    preview.loop((dt) => {
      visual?.root?.userData?.bbEnvTick?.(dt, { renderer });
      rig.update(dt);
      pivot.setView(rig.camera, renderer.domElement.height);
      const prefs = multiVpHost.getPrefs();
      const onePane = !prefs || Boolean(prefs.maximizedPaneId) || prefs.layoutMode === 'single';
      if (showPpRef.current === true && onePane) {
        rig.render(scene, (_renderer, drawScene, drawCamera) => {
          const usedComposer = pp.render(drawCamera, dt);
          if (!usedComposer) renderer.render(drawScene, drawCamera);
        });
        return;
      }
      rig.render(scene);
    });

    return () => preview.dispose();
  }, [assetResolver, multiVpHost]);

  useEffect(() => {
    definitionRef.current = definition;
  }, [definition]);

  useEffect(() => {
    apiRef.current?.rebuildVisual?.(definitionRef.current);
  }, [defKey, assetResolver]);

  return (
    <div
      className="bb-particle-preview-canvas-host"
      ref={multiVp.enabled ? multiVp.shellRef : undefined}
    >
      {multiVp.enabled && multiVp.prefs ? (
        <ViewportLayout
          prefs={multiVp.prefs}
          shellWidth={multiVp.shellWidth}
          shellHeight={multiVp.shellHeight}
          layoutOnly
          previewChips="particles"
          onChangePrefs={multiVp.onChangePrefs}
          onActivatePane={multiVp.onActivatePane}
          onResetCamera={(paneId) => {
            setParticlePrefs((prev) => {
              if (!prev) return prev;
              const panes = (prev.panes || []).map((pane) => (
                pane.id === paneId ? resetParticlePreviewPane(pane) : pane
              ));
              return { ...prev, panes, activePaneId: paneId || prev.activePaneId };
            });
          }}
        />
      ) : null}
      <canvas
        ref={canvasRef}
        className="bb-particle-preview-canvas"
        aria-label="Particle preview"
      />
    </div>
  );
}
