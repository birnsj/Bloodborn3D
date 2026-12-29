import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { applySkyboxDefinition, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { normalizeSkyboxDefinition } from '../../skybox/SkyboxDefinition.js';
import { SkyCloudSphere } from '../../runtime/skyScene/SkyCloudSphere.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { createPreviewCameraRig } from '../preview/previewCameraRig.js';
import { createPreviewHost } from '../preview/previewHost.js';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';
import { ownedMapOpenPrefs } from '../ownedMap/ownedMapViewPrefs.js';

/**
 * Live preview of a Skybox object: the sky as backdrop, a mirror sphere and a
 * matte sphere on a dark ground so reflections, exposure and the sky's lights
 * are all visible. Level-style multi-pane + Level Perspective camera controls.
 */
export function SkyboxPreviewCanvas({ definition }) {
  const { gridSize } = useEditor();
  const { settings } = useEditorSettings();
  const { registry } = useAssetBrowser();
  const showGrid = settings.showGrid !== false;
  const multiVp = usePreviewMultiViewport(PREVIEW_VIEWPORT_STORAGE.skybox);
  const multiVpHost = multiVp.hostAccess;
  const lookOpenedRef = useRef(false);
  const lookPrefs = multiVp.prefs;
  const setLookPrefs = multiVp.setPrefs;
  useEffect(() => {
    if (!lookPrefs || lookOpenedRef.current) return;
    lookOpenedRef.current = true;
    const next = ownedMapOpenPrefs(lookPrefs, { meterFraming: false });
    if (next !== lookPrefs) setLookPrefs(next);
  }, [lookPrefs, setLookPrefs]);
  const hostRef = useRef(null);
  const skyRef = useRef(null);
  const lightsRef = useRef(null);
  const groundRef = useRef(null);
  const gridRef = useRef(null);
  const sceneRef = useRef(null);
  const cloudsRef = useRef(null);
  const latestRef = useRef(definition);
  useEffect(() => {
    latestRef.current = definition;
  }, [definition]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    camera.position.set(2.5, 1.2, 3.5);

    const preview = createPreviewHost({ container: host });
    const { renderer } = preview;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0, 0);
    controls.update();
    preview.own(controls);

    // Same Perspective controls as the Level viewport (RMB freelook, WASD/QE, …).
    const rig = createPreviewCameraRig({
      canvas: renderer.domElement,
      renderer,
      controls,
      camera,
      viewport: multiVpHost,
      getClassicOrbitWanted: () => false,
    });
    preview.own(rig);

    const ambient = new THREE.AmbientLight(0xffffff, 0.3);
    const key = new THREE.DirectionalLight(0xffffff, 1);
    const fill = new THREE.DirectionalLight(0xffffff, 0.3);
    fill.position.set(-4, 2, -3);
    const rim = new THREE.DirectionalLight(0xffffff, 0.2);
    rim.position.set(0, 3, -6);
    scene.add(ambient, key, fill, rim);
    const lights = { ambient, key, fill, rim };
    lightsRef.current = lights;

    const own = preview.own;

    const mirror = new THREE.Mesh(
      own(new THREE.SphereGeometry(0.7, 64, 32)),
      own(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04 })),
    );
    mirror.position.set(-0.85, 0.7, 0);
    const matte = new THREE.Mesh(
      own(new THREE.SphereGeometry(0.7, 64, 32)),
      own(new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0, roughness: 0.85 })),
    );
    matte.position.set(0.85, 0.7, 0);
    const ground = new THREE.Mesh(
      own(new THREE.CircleGeometry(6, 64)),
      own(new THREE.MeshStandardMaterial({
        color: normalizeSkyboxDefinition(latestRef.current).groundColor,
        roughness: 0.95,
        metalness: 0,
      })),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    scene.add(mirror, matte, ground);
    groundRef.current = ground;
    sceneRef.current = scene;
    preview.own(attachPreviewScaleMarks(scene, { floorY: 0 }));

    const sky = preview.own(applySkyboxDefinition(renderer, scene, latestRef.current));
    skyRef.current = sky;
    const clouds = new SkyCloudSphere();
    clouds.mesh.scale.setScalar(0.05);
    scene.add(clouds.mesh);
    cloudsRef.current = clouds;
    preview.own(() => {
      skyRef.current = null;
      lightsRef.current = null;
      groundRef.current = null;
      sceneRef.current = null;
      clouds.dispose();
      cloudsRef.current = null;
      if (gridRef.current) {
        gridRef.current.geometry?.dispose?.();
        const mats = gridRef.current.material;
        (Array.isArray(mats) ? mats : [mats]).forEach((m) => m?.dispose?.());
        gridRef.current = null;
      }
    });

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      rig.resize(w, h);
    };
    preview.observeResize(host, resize);
    preview.loop((dt) => {
      clouds.tick(dt);
      rig.update(dt);
      const cam = rig.camera;
      clouds.setPerspectiveVisible(!cam?.isOrthographicCamera);
      rig.render(scene);
    });

    return () => preview.dispose();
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
    const clouds = cloudsRef.current;
    if (clouds) {
      clouds.setOpacity(normalized.cloudOpacity);
      clouds.setScrollSpeed(normalized.cloudScrollSpeed);
      clouds.setYawDegrees(normalized.rotation);
      const asset = (registry?.assets || []).find((a) => a.id === normalized.cloudTextureAssetId);
      const url = asset?.path ? publicAssetUrl(asset.path) : null;
      clouds.setTextureUrl(url, normalized.cloudTextureAssetId);
    }
  }, [definition, registry]);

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
    grid.position.y = 0;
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
