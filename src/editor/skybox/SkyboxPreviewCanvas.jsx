import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { applySkyboxDefinition, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { normalizeSkyboxDefinition } from '../../skybox/SkyboxDefinition.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';

/**
 * Live preview of a Skybox object: the sky as backdrop, a mirror sphere and a
 * matte sphere on a dark ground so reflections, exposure and the sky's lights
 * are all visible. Drag to look around.
 */
export function SkyboxPreviewCanvas({ definition }) {
  const { gridSize } = useEditor();
  const { settings } = useEditorSettings();
  const showGrid = settings.showGrid !== false;
  const hostRef = useRef(null);
  const skyRef = useRef(null);
  const lightsRef = useRef(null);
  const groundRef = useRef(null);
  const gridRef = useRef(null);
  const sceneRef = useRef(null);
  const latestRef = useRef(definition);
  // Declared first so the scene effect below sees the current draft on mount.
  useEffect(() => {
    latestRef.current = definition;
  }, [definition]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.3);
    const key = new THREE.DirectionalLight(0xffffff, 1);
    const fill = new THREE.DirectionalLight(0xffffff, 0.3);
    fill.position.set(-4, 2, -3);
    const rim = new THREE.DirectionalLight(0xffffff, 0.2);
    rim.position.set(0, 3, -6);
    scene.add(ambient, key, fill, rim);
    const lights = { ambient, key, fill, rim };
    lightsRef.current = lights;

    const disposables = [];
    const own = (obj) => { disposables.push(obj); return obj; };

    const mirror = new THREE.Mesh(
      own(new THREE.SphereGeometry(0.7, 64, 32)),
      own(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04 })),
    );
    mirror.position.set(-0.85, 0.1, 0);
    const matte = new THREE.Mesh(
      own(new THREE.SphereGeometry(0.7, 64, 32)),
      own(new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0, roughness: 0.85 })),
    );
    matte.position.set(0.85, 0.1, 0);
    const ground = new THREE.Mesh(
      own(new THREE.CircleGeometry(6, 64)),
      own(new THREE.MeshStandardMaterial({
        color: normalizeSkyboxDefinition(latestRef.current).groundColor,
        roughness: 0.95,
        metalness: 0,
      })),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.6;
    scene.add(mirror, matte, ground);
    groundRef.current = ground;
    sceneRef.current = scene;

    const sky = applySkyboxDefinition(renderer, scene, latestRef.current);
    skyRef.current = sky;

    // Drag to look around; the camera orbits the spheres.
    let yaw = 0.4;
    let pitch = 0.18;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const placeCamera = () => {
      const r = 4.2;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * r,
        0.1 + Math.sin(pitch) * r,
        Math.cos(yaw) * Math.cos(pitch) * r,
      );
      camera.lookAt(0, 0, 0);
    };
    const onDown = (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.008;
      pitch = Math.min(1.3, Math.max(-0.15, pitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = (e) => {
      dragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };
    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      placeCamera();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      sky.dispose();
      skyRef.current = null;
      lightsRef.current = null;
      groundRef.current = null;
      sceneRef.current = null;
      if (gridRef.current) {
        gridRef.current.geometry?.dispose?.();
        const mats = gridRef.current.material;
        (Array.isArray(mats) ? mats : [mats]).forEach((m) => m?.dispose?.());
        gridRef.current = null;
      }
      for (const d of disposables) d.dispose?.();
      contextGuard.dispose();
      renderer.dispose();
      if (el.parentNode === host) host.removeChild(el);
    };
  }, []);

  // Re-apply the draft whenever it changes (the HDR reloads only when its asset id does).
  useEffect(() => {
    const sky = skyRef.current;
    const lights = lightsRef.current;
    if (!sky || !lights || !definition) return;
    sky.update(definition);
    const normalized = normalizeSkyboxDefinition(definition);
    groundRef.current?.material.color.set(normalized.groundColor);
    const scene = lights.key.parent;
    if (scene) setPreviewSkyRotation(scene, normalized.rotation);
    applySkyLights(lights, normalized.lighting, normalized.rotation);
  }, [definition]);

  // Same show-grid checkbox as the Level viewport. Cell size follows the toolbar Grid value.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return undefined;
    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.geometry?.dispose?.();
      const mats = gridRef.current.material;
      (Array.isArray(mats) ? mats : [mats]).forEach((m) => m?.dispose?.());
      gridRef.current = null;
    }
    if (!showGrid) return undefined;
    const grid = createPreviewGridHelper(gridSize, { extentMeters: 6 });
    grid.position.y = -0.58;
    scene.add(grid);
    gridRef.current = grid;
    return undefined;
  }, [showGrid, gridSize]);

  return (
    <div
      ref={hostRef}
      className="bb-skybox-preview"
      aria-label="Skybox preview"
    />
  );
}
