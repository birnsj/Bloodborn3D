import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { applySkyboxDefinition, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { normalizeSkyboxDefinition } from '../../skybox/SkyboxDefinition.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { createPreviewMultiViewportHost } from '../preview/attachPreviewMultiViewport.js';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';

/**
 * Live preview of a Skybox object: the sky as backdrop, a mirror sphere and a
 * matte sphere on a dark ground so reflections, exposure and the sky's lights
 * are all visible. Level-style multi-pane + OrbitControls.
 */
export function SkyboxPreviewCanvas({ definition }) {
  const { gridSize } = useEditor();
  const { settings } = useEditorSettings();
  const showGrid = settings.showGrid !== false;
  const multiVp = usePreviewMultiViewport(PREVIEW_VIEWPORT_STORAGE.skybox);
  const multiVpHost = multiVp.hostAccess;
  const hostRef = useRef(null);
  const skyRef = useRef(null);
  const lightsRef = useRef(null);
  const groundRef = useRef(null);
  const gridRef = useRef(null);
  const sceneRef = useRef(null);
  const latestRef = useRef(definition);
  useEffect(() => {
    latestRef.current = definition;
  }, [definition]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const scene = new THREE.Scene();
    let camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    camera.position.set(2.5, 1.2, 3.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0, 0);
    controls.update();

    let previewCam = {
      update: () => { controls.update(); },
      renderOverlay: () => {},
      dispose: () => {},
    };
    let classicOrbitOn = true;

    const bindPerspectiveCam = () => {
      previewCam = {
        update: () => { controls.update(); },
        renderOverlay: () => {},
        dispose: () => {},
      };
      classicOrbitOn = true;
      controls.enableDamping = true;
      controls.enableRotate = true;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
    };
    bindPerspectiveCam();

    const multiHost = createPreviewMultiViewportHost({
      getPrefs: multiVpHost.getPrefs,
      setLivePrefs: multiVpHost.setLivePrefs,
      persistPrefs: multiVpHost.persistPrefs,
      controls,
      getPreviewCam: () => previewCam,
      setPreviewCam: (v) => { previewCam = v; },
      bindPerspectiveCam: () => bindPerspectiveCam(),
      getClassicOrbitOn: () => classicOrbitOn,
      setClassicOrbitOn: (v) => { classicOrbitOn = v; },
      getClassicOrbitWanted: () => true,
    });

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

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      multiHost.setSize(w, h);
      renderer.setSize(w, h, false);
      const next = multiHost.rebind();
      if (next) camera = next;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const el = renderer.domElement;
    const onPanePointerDown = (e) => multiHost.onPointerDown(e, el);
    el.addEventListener('pointerdown', onPanePointerDown);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      multiHost.tickPerspectiveOrbit();
      if (multiHost.camera) camera = multiHost.camera;
      controls.update();
      if (!multiHost.render(renderer, scene)) {
        renderer.render(scene, camera);
      }
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onPanePointerDown);
      controls.dispose();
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
  }, [multiVpHost]);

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
      className="bb-skybox-preview"
      aria-label="Skybox preview"
      ref={multiVp.enabled ? multiVp.shellRef : undefined}
    >
      {multiVp.enabled && multiVp.prefs ? (
        <ViewportLayout
          prefs={multiVp.prefs}
          shellWidth={multiVp.shellWidth}
          shellHeight={multiVp.shellHeight}
          layoutOnly
          onChangePrefs={multiVp.onChangePrefs}
          onActivatePane={multiVp.onActivatePane}
          onResetCamera={multiVp.onResetCamera}
        />
      ) : null}
      <div ref={hostRef} className="bb-skybox-preview__host" />
    </div>
  );
}
