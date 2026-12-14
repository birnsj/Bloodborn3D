import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { particleSystemDraftFingerprint } from '../../particles/ParticleSystemDefinition.js';
import { createParticleEmitterVisual } from '../../runtime/particles/createParticleEmitterVisual.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { DEFAULT_PREVIEW_SKY, isPreviewSkyNone } from '../materials/previewDisplayOptions.js';
import {
  attachPreviewLevelCamera,
  configurePreviewOrbitClassic,
} from '../preview/previewLevelCamera.js';

/**
 * Live WebGL Points preview of a particle system definition (V2 multi-emitter).
 * Same camera chrome as Characters / Mesh previews: Level-like navigation +
 * ViewHelper by default; classic LMB Orbit when `classicOrbit` is on; optional Sky Box.
 */
export function ParticlePreviewCanvas({
  definition = null,
  sky = DEFAULT_PREVIEW_SKY,
  skyRotation = 0,
  classicOrbit = false,
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const classicOrbitRef = useRef(Boolean(classicOrbit));
  const { assetResolver } = useAssetBrowser();
  const defKey = particleSystemDraftFingerprint(definition);

  useEffect(() => {
    classicOrbitRef.current = Boolean(classicOrbit);
  }, [classicOrbit]);

  useEffect(() => {
    skyRef.current = sky;
    skyRotationRef.current = skyRotation;
    apiRef.current?.setSky?.(sky, skyRotation);
  }, [sky, skyRotation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1016');

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(1.8, 1.2, 2.6);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = false;
    controls.target.set(0, 0.45, 0);
    controls.update();

    let previewCam = null;
    let classicOrbitOn = null;
    const bindPreviewCam = (classic) => {
      previewCam?.dispose?.();
      if (classic) {
        configurePreviewOrbitClassic(controls, {
          keepDamping: Boolean(controls.enableDamping),
        });
        previewCam = {
          update: () => { controls.update(); },
          renderOverlay: () => {},
          dispose: () => {},
        };
      } else {
        previewCam = attachPreviewLevelCamera({
          camera,
          canvas,
          controls,
          renderer,
          flySpeed: 2.5,
        });
      }
      classicOrbitOn = classic;
    };
    bindPreviewCam(Boolean(classicOrbitRef.current));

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

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshStandardMaterial({ color: '#141c28', roughness: 0.95, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    const grid = new THREE.GridHelper(6, 12, 0x2a3548, 0x1a2230);
    grid.position.y = 0.001;
    scene.add(grid);

    let disposed = false;
    let raf = 0;
    let visual = null;
    let lastTick = performance.now();

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth || 1);
      const h = Math.max(1, canvas.clientHeight || 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const resolveTextureUrl = (id) => {
      const path = assetResolver?.getTextureUrl?.(id);
      return path || null;
    };

    void (async () => {
      try {
        const built = await createParticleEmitterVisual(definition, {
          resolveTextureUrl,
          qualityId: 'ultra',
          editMode: true,
        });
        if (disposed) {
          built.dispose?.();
          return;
        }
        visual = built;
        scene.add(built.root);
      } catch (err) {
        console.warn('[BloodBound] particle preview build failed', err);
      }
    })();

    apiRef.current = { setSky };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;

      if (Boolean(classicOrbitRef.current) !== classicOrbitOn) {
        bindPreviewCam(Boolean(classicOrbitRef.current));
      }

      visual?.root?.userData?.bbEnvTick?.();
      previewCam?.update(dt);
      controls.update();
      renderer.render(scene, camera);
      previewCam?.renderOverlay();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      apiRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      previewCam?.dispose?.();
      controls.dispose();
      if (visual) {
        scene.remove(visual.root);
        visual.dispose?.();
      }
      floor.geometry.dispose();
      floor.material.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      skyHandle?.dispose();
      contextGuard.dispose();
      renderer.dispose();
    };
  }, [assetResolver, defKey, definition]);

  return (
    <canvas
      ref={canvasRef}
      className="bb-particle-preview-canvas"
      aria-label="Particle preview"
    />
  );
}
