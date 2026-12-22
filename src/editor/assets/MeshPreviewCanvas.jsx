import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { createThreeMaterial, assetUrl } from '../../runtime/materialFactory.js';
import { disposeObjectTree, disposeOwnedMaterial } from '../../runtime/gpuResources.js';
import { applyMaterialPreviewLook } from './materialPreviewLook.js';
import { MESH_THUMB_SIZE } from './meshThumbnailBake.js';
import { BrushGizmo } from '../BrushGizmo.js';
import { toMeters, toEditorUnits } from '../../core/units.js';
import { normalizeContentOffset } from '../../core/contentOffset.js';
import { applyAssetPivotDragDelta } from '../../rules/assetPivotPreview.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { DEFAULT_PREVIEW_SKY, PREVIEW_SHAPES, isPreviewSkyNone } from '../materials/previewDisplayOptions.js';
import { attachPreviewLevelCamera } from '../preview/previewLevelCamera.js';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { expandBoundsForScaleMarks } from '../meshy/modelPreviewOverlays.js';

// Shapes the Material Editor preview offers (ids come from previewDisplayOptions.js).
const PREVIEW_SHAPE_IDS = new Set(PREVIEW_SHAPES.map((s) => s.id));

function previewGeometry(shape) {
  switch (shape) {
    case 'cube': return new THREE.BoxGeometry(0.95, 0.95, 0.95);
    case 'plane': return new THREE.PlaneGeometry(1.3, 1.3, 1, 1);
    case 'cylinder': return new THREE.CylinderGeometry(0.45, 0.45, 0.95, 64, 1);
    case 'cone': return new THREE.ConeGeometry(0.55, 1.0, 64, 1);
    case 'torus': return new THREE.TorusGeometry(0.42, 0.18, 32, 96);
    default: return new THREE.SphereGeometry(0.55, 64, 48);
  }
}

function makeAxisHelper(size = 0.35, colors = [0xe74c3c, 0x2ecc71, 0x3498db]) {
  const group = new THREE.Group();
  group.name = 'AxisHelper';
  const axes = [
    { dir: [1, 0, 0], color: colors[0] },
    { dir: [0, 1, 0], color: colors[1] },
    { dir: [0, 0, 1], color: colors[2] },
  ];
  for (const a of axes) {
    const arrow = new THREE.ArrowHelper(
      new THREE.Vector3(...a.dir),
      new THREE.Vector3(),
      size,
      a.color,
      size * 0.22,
      size * 0.14,
    );
    arrow.traverse((o) => {
      if (o.material) {
        o.material.depthTest = false;
        o.material.depthWrite = false;
        o.material.transparent = true;
        o.renderOrder = 30;
      }
    });
    group.add(arrow);
  }
  return group;
}

function makePivotMarker() {
  const group = new THREE.Group();
  group.name = 'ProposedPivotMarker';
  const geo = new THREE.OctahedronGeometry(0.06, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf0c040,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 31;
  group.add(mesh);
  group.add(makeAxisHelper(0.28, [0xf39c12, 0xf1c40f, 0xe67e22]));
  return group;
}

/**
 * Independent Three.js preview for Asset Viewer — not a GameRuntime.
 * Optional pivot editing reuses BrushGizmo; geometry stays fixed while the draft
 * contentOffset (proposed pivot) updates. Imperative: captureIconPngBlob.
 */
export const MeshPreviewCanvas = forwardRef(function MeshPreviewCanvas({
  url,
  contentOffset = null,
  pivotEditMode = false,
  onContentOffsetChange = null,
  onPivotDragActiveChange = null,
  snapEnabled = true,
  snapSize = 25,
  previewRotationY = 0,
  previewScale = 1,
  /** Sky Box preset id and rotation (display only); None (`none`) keeps the original look. */
  sky = DEFAULT_PREVIEW_SKY,
  skyRotation = 0,
}, ref) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const propsRef = useRef({});
  propsRef.current = {
    contentOffset,
    pivotEditMode,
    onContentOffsetChange,
    onPivotDragActiveChange,
    snapEnabled,
    snapSize,
    previewRotationY,
    previewScale,
  };

  useImperativeHandle(ref, () => ({
    captureIconPngBlob: (opts) => {
      if (!apiRef.current?.captureIconPngBlob) {
        return Promise.reject(new Error('Mesh preview is not ready'));
      }
      return apiRef.current.captureIconPngBlob(opts);
    },
    cancelPivotDrag: () => apiRef.current?.cancelPivotDrag?.(),
    isPivotDragging: () => Boolean(apiRef.current?.isPivotDragging?.()),
  }), []);

  // Scene lifetime tied to url.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !url) return undefined;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);
    const detachScaleMarks = attachPreviewScaleMarks(scene);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
    camera.position.set(1.8, 1.4, 2.2);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.target.set(0, 0.4, 0);
    const levelCam = attachPreviewLevelCamera({
      camera,
      canvas,
      controls,
      renderer,
      isBlocked: () => Boolean(drag),
    });

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(3, 5, 2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8b8d0, 0.35);
    fill.position.set(-2, 2, -3);
    scene.add(fill);

    // A Sky Box preset replaces the background and re-lights the scene; None
    // puts back the values above. The preset has no rim light in this preview.
    const noRim = { intensity: 0 };
    let skyHandle = null;
    let appliedSkyId = null;
    const setSky = (skyId, rotationDeg) => {
      const wantSkyId = skyId && !isPreviewSkyNone(skyId) ? skyId : null;
      // Only rebuild on a new sky: rotating must not reload an HDR sky.
      if (wantSkyId !== appliedSkyId) {
        skyHandle?.dispose();
        skyHandle = wantSkyId ? applyPreviewSky(renderer, scene, wantSkyId) : null;
        appliedSkyId = wantSkyId;
      }
      if (skyHandle) {
        const degrees = skyHandle.rotated(rotationDeg);
        setPreviewSkyRotation(scene, degrees);
        applySkyLights({ ambient, key, fill, rim: noRim }, skyHandle.lighting, degrees);
        return;
      }
      scene.background = new THREE.Color(0x141820);
      setPreviewSkyRotation(scene, 0);
      ambient.color.set(0xffffff);
      ambient.intensity = 0.55;
      key.color.set(0xffffff);
      key.intensity = 0.9;
      key.position.set(3, 5, 2);
      fill.color.set(0xa8b8d0);
      fill.intensity = 0.35;
      fill.position.set(-2, 2, -3);
    };
    setSky(skyRef.current, skyRotationRef.current);

    const grid = new THREE.GridHelper(4, 8, 0x3a4555, 0x2a3038);
    scene.add(grid);

    // Mesh stays fixed at meshAnchor; pivot visual moves with −contentOffset.
    const meshAnchor = new THREE.Group();
    meshAnchor.name = 'MeshAnchor';
    scene.add(meshAnchor);

    const previewXform = new THREE.Group();
    previewXform.name = 'PivotPreviewXform';
    meshAnchor.add(previewXform);

    const contentHold = new THREE.Group();
    contentHold.name = 'ContentHold';
    previewXform.add(contentHold);

    const originMarker = makeAxisHelper(0.32);
    originMarker.name = 'ImportedOrigin';
    contentHold.add(originMarker);

    const pivotHold = new THREE.Group();
    pivotHold.name = 'PivotHold';
    meshAnchor.add(pivotHold);

    const pivotMarker = makePivotMarker();
    pivotHold.add(pivotMarker);

    const gizmo = new BrushGizmo(scene);
    gizmo.setMode('move');
    gizmo.setSpace('world');
    gizmo.setVisible(false);

    let root = null;
    let raf = 0;
    let disposed = false;
    let drag = null;
    const ndc = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();

    const fitCameraToMesh = () => {
      if (!root) return;
      const meshBox = new THREE.Box3().setFromObject(contentHold);
      const meshSize = new THREE.Vector3();
      meshBox.getSize(meshSize);
      const box = meshBox.clone();
      // Measuring is a 3 m Metrics ruler; a tight mesh fit would crop it.
      if (getMeasuringRigState().show) expandBoundsForScaleMarks(box, meshBox.min.y);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      // Frame content without baking a position into the mesh (preserves imported origin).
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const dist = maxDim * 2.2;
      camera.position.set(center.x + dist, center.y + dist * 0.7, center.z + dist);
      controls.target.copy(center);
      controls.update();
      const gridScale = Math.max(2, Math.max(meshSize.x, meshSize.y, meshSize.z, 0.001) * 2.5);
      grid.scale.setScalar(gridScale / 4);
      grid.position.y = meshBox.min.y;
    };
    const stopMeasuringFit = subscribeMeasuringRig(() => fitCameraToMesh());

    const syncPivotVisual = () => {
      const offset = normalizeContentOffset(propsRef.current.contentOffset);
      // Pivot in mesh space = −contentOffset. Mesh imported origin stays at meshAnchor (0).
      const px = -toMeters(offset.x);
      const py = -toMeters(offset.y);
      const pz = -toMeters(offset.z);
      pivotHold.position.set(px, py, pz);

      // previewXform at pivot; contentHold at +offset so identity R/S keeps mesh at origin.
      // Non-identity R/S orbits and scales the mesh around the proposed pivot.
      previewXform.position.set(px, py, pz);
      const rotY = THREE.MathUtils.degToRad(Number(propsRef.current.previewRotationY) || 0);
      const scl = Math.max(0.05, Number(propsRef.current.previewScale) || 1);
      previewXform.rotation.set(0, rotY, 0);
      previewXform.scale.setScalar(scl);
      contentHold.position.set(-px, -py, -pz);
      contentHold.rotation.set(0, 0, 0);
      contentHold.scale.setScalar(1);

      const showPivot = propsRef.current.contentOffset != null;
      pivotHold.visible = showPivot;
      originMarker.visible = showPivot;
      const edit = Boolean(propsRef.current.pivotEditMode) && showPivot;
      if (edit) {
        gizmo.update([{ position: {
          x: toEditorUnits(px),
          y: toEditorUnits(py),
          z: toEditorUnits(pz),
        } }], null);
        gizmo.setMode('move');
        gizmo.setVisible(true);
        gizmo.updateScreenScale(camera);
      } else {
        gizmo.setVisible(false);
      }
    };

    const pointerNdc = (e) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(rect.width, 1);
      const h = Math.max(rect.height, 1);
      ndc.x = ((e.clientX - rect.left) / w) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / h) * 2 + 1;
      return ndc;
    };

    const onPointerDown = (e) => {
      if (!propsRef.current.pivotEditMode || disposed) return;
      pointerNdc(e);
      raycaster.setFromCamera(ndc, camera);
      gizmo.updateScreenScale(camera);
      const hit = gizmo.pick(raycaster);
      if (!hit || hit.kind !== 'move') return;
      e.preventDefault();
      e.stopPropagation();
      controls.enabled = false;
      gizmo.beginDrag(hit, raycaster.ray);
      drag = {
        axis: hit.axis,
        startOffset: normalizeContentOffset(propsRef.current.contentOffset),
      };
      propsRef.current.onPivotDragActiveChange?.(true);
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    };

    const onPointerMove = (e) => {
      if (!drag || disposed) return;
      pointerNdc(e);
      raycaster.setFromCamera(ndc, camera);
      const sample = gizmo.sampleDrag(raycaster.ray);
      if (!sample || sample.kind !== 'move') return;
      const next = applyAssetPivotDragDelta(
        drag.startOffset,
        { axis: sample.axis, deltaEditor: sample.deltaEditor },
        {
          snap: Boolean(propsRef.current.snapEnabled),
          snapSize: propsRef.current.snapSize,
        },
      );
      propsRef.current.onContentOffsetChange?.(next);
    };

    const endPivotDrag = (commit) => {
      if (!drag) return;
      gizmo.endDrag?.();
      const cancelled = commit === false;
      if (cancelled) {
        propsRef.current.onContentOffsetChange?.(drag.startOffset);
      }
      drag = null;
      controls.enabled = true;
      propsRef.current.onPivotDragActiveChange?.(false);
    };

    const onPointerUp = () => endPivotDrag(true);

    const resize = () => {
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 200;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      gizmo.updateScreenScale(camera);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    cloneLoadedMesh(url).then((loaded) => {
      if (!loaded?.root) return;
      if (disposed) {
        disposeObjectTree(loaded.root);
        return;
      }
      root = loaded.root;
      contentHold.add(root);
      fitCameraToMesh();
      syncPivotVisual();
    });

    apiRef.current = {
      setSky,
      syncPivotVisual,
      cancelPivotDrag: () => endPivotDrag(false),
      isPivotDragging: () => Boolean(drag),
      async captureIconPngBlob({ size = MESH_THUMB_SIZE } = {}) {
        if (disposed) throw new Error('Mesh preview was closed');
        if (!root) throw new Error('Mesh is still loading');

        controls.update();
        const prevGrid = grid.visible;
        const prevOrigin = originMarker.visible;
        const prevPivot = pivotHold.visible;
        const prevGizmo = gizmo.root.visible;
        // Mesh icons keep the neutral dark backdrop whatever Sky Box is showing.
        const prevBackground = scene.background;
        scene.background = new THREE.Color(0x141820);
        grid.visible = false;
        originMarker.visible = false;
        pivotHold.visible = false;
        gizmo.setVisible(false);

        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = size;
        thumbCanvas.height = size;
        const thumbRenderer = new THREE.WebGLRenderer({
          canvas: thumbCanvas,
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'low-power',
        });
        thumbRenderer.setPixelRatio(1);
        thumbRenderer.setSize(size, size, false);
        thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
        thumbRenderer.setClearColor(0x141820, 1);

        const prevAspect = camera.aspect;
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        try {
          thumbRenderer.render(scene, camera);
          const blob = await new Promise((resolve, reject) => {
            thumbCanvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Failed to encode mesh icon PNG'))),
              'image/png',
            );
          });
          return blob;
        } finally {
          camera.aspect = prevAspect;
          camera.updateProjectionMatrix();
          scene.background = prevBackground;
          grid.visible = prevGrid;
          originMarker.visible = prevOrigin;
          pivotHold.visible = prevPivot;
          gizmo.setVisible(prevGizmo);
          thumbRenderer.dispose();
        }
      },
    };

    let lastTick = performance.now();
    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      syncPivotVisual();
      levelCam.update(dt);
      controls.update();
      renderer.render(scene, camera);
      levelCam.renderOverlay();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      apiRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      endPivotDrag(false);
      levelCam.dispose();
      controls.dispose();
      gizmo.dispose();
      if (root) {
        contentHold.remove(root);
        disposeObjectTree(root);
        root = null;
      }
      stopMeasuringFit();
      detachScaleMarks();
      scene.remove(meshAnchor);
      disposeObjectTree(meshAnchor);
      skyHandle?.dispose();
      contextGuard.dispose();
      renderer.dispose();
    };
  }, [url]);

  // Sky changes update the live scene in place; the renderer is not rebuilt.
  useEffect(() => {
    skyRef.current = sky;
    skyRotationRef.current = skyRotation;
    apiRef.current?.setSky?.(sky, skyRotation);
  }, [sky, skyRotation]);

  // Prop-driven visual sync without remounting the scene.
  useEffect(() => {
    apiRef.current?.syncPivotVisual?.();
  }, [
    contentOffset?.x, contentOffset?.y, contentOffset?.z,
    pivotEditMode, previewRotationY, previewScale, snapEnabled, snapSize,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className={`bb-mesh-preview-canvas${pivotEditMode ? ' bb-mesh-preview-canvas--pivot-edit' : ''}`}
      data-pivot-edit={pivotEditMode ? '1' : '0'}
    />
  );
});

/**
 * Lit PBR material preview for the Asset Viewer and the Material Editor.
 * Imperative API: `captureIconPngBlob({ size })` for Generate Icon from the current camera.
 * @param {string} [shape] one of PREVIEW_SHAPES
 * @param {string} [sky] Sky Box preset id; None (`none`) keeps the original look
 * @param {number} [skyRotation] degrees around Y, applied to the sky and its key light
 * @param {boolean} [showFloor] soft ground disc under the preview mesh (default on)
 */
export const MaterialPreviewCanvas = forwardRef(function MaterialPreviewCanvas({
  definition = null,
  color = '#8a9099',
  mapUrl = null,
  getTextureUrl = null,
  shape = 'sphere',
  /** Degrees around Y — moves the key light for interactive lighting previews. */
  lightAzimuth = null,
  sky = DEFAULT_PREVIEW_SKY,
  skyRotation = 0,
  showFloor = true,
}, ref) {
  const canvasRef = useRef(null);
  const lightRef = useRef(null);
  const apiRef = useRef(null);
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const showFloorRef = useRef(showFloor);
  const previewShape = PREVIEW_SHAPE_IDS.has(shape) ? shape : 'sphere';
  // Fingerprint all authorable fields so Batch 2 maps/flags invalidate the preview.
  const defKey = definition
    ? `${JSON.stringify(definition)}|${previewShape}|${
      typeof getTextureUrl === 'function' && definition.normalMapId
        ? getTextureUrl(definition.normalMapId)
        : ''
    }|${
      typeof getTextureUrl === 'function' && definition.roughnessMapId
        ? getTextureUrl(definition.roughnessMapId)
        : ''
    }`
    : `${color}|${mapUrl || ''}|${previewShape}`;

  useImperativeHandle(ref, () => ({
    captureIconPngBlob: (opts) => {
      if (!apiRef.current?.captureIconPngBlob) {
        return Promise.reject(new Error('Material preview is not ready'));
      }
      return apiRef.current.captureIconPngBlob(opts);
    },
  }), []);

  // Sky changes update the live scene in place; the renderer is not rebuilt.
  useEffect(() => {
    skyRef.current = sky;
    skyRotationRef.current = skyRotation;
    apiRef.current?.setSky?.(sky, skyRotation);
  }, [sky, skyRotation]);

  useEffect(() => {
    showFloorRef.current = showFloor;
    apiRef.current?.setShowFloor?.(showFloor);
  }, [showFloor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    // preserveDrawingBuffer so Generate Icon can read the same pixels the user sees.
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const studioEnv = applyMaterialPreviewLook(renderer, scene);
    const detachScaleMarks = attachPreviewScaleMarks(scene, { floorY: -0.56 });

    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
    camera.position.set(1.55, 0.85, 1.85);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 1.2;
    controls.maxDistance = 4;
    controls.target.set(0, 0, 0);
    const materialDefaultDir = new THREE.Vector3(1.55, 0.85, 1.85).normalize();
    const materialDefaultDist = Math.hypot(1.55, 0.85, 1.85);
    const frameMaterialCamera = () => {
      const measuring = getMeasuringRigState().show;
      // Default sphere framing crops the 1.2–3.0 m Metrics lines.
      controls.maxDistance = measuring ? 8 : 4;
      const dist = measuring ? 6.4 : materialDefaultDist;
      camera.position.copy(controls.target).addScaledVector(materialDefaultDir, dist);
      controls.update();
    };
    frameMaterialCamera();
    const stopMeasuringFit = subscribeMeasuringRig(frameMaterialCamera);

    const ambient = new THREE.AmbientLight(0xb8c4d8, 0.22);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xfff2e0, 1.55);
    key.position.set(2.4, 3.2, 2.0);
    scene.add(key);
    lightRef.current = key;
    const fill = new THREE.DirectionalLight(0x8aa0c0, 0.4);
    fill.position.set(-2.2, 1.4, -1.8);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xd0e0ff, 0.35);
    rim.position.set(0.2, 1.0, -2.5);
    scene.add(rim);

    // A Sky Box preset replaces the background and re-lights the scene; None
    // puts back the values above. Lives in this effect so it can read the scene.
    let skyHandle = null;
    let appliedSkyId = null;
    const setSky = (skyId, rotationDeg) => {
      const wantSkyId = skyId && !isPreviewSkyNone(skyId) ? skyId : null;
      // Only rebuild on a new sky: rotating must not reload an HDR sky.
      if (wantSkyId !== appliedSkyId) {
        skyHandle?.dispose();
        skyHandle = wantSkyId ? applyPreviewSky(renderer, scene, wantSkyId) : null;
        appliedSkyId = wantSkyId;
      }
      if (skyHandle) {
        const degrees = skyHandle.rotated(rotationDeg);
        setPreviewSkyRotation(scene, degrees);
        applySkyLights({ ambient, key, fill, rim }, skyHandle.lighting, degrees);
        return;
      }
      scene.background = new THREE.Color(0x12161d);
      setPreviewSkyRotation(scene, 0);
      ambient.color.set(0xb8c4d8);
      ambient.intensity = 0.22;
      key.color.set(0xfff2e0);
      key.intensity = 1.55;
      key.position.set(2.4, 3.2, 2.0);
      fill.color.set(0x8aa0c0);
      fill.intensity = 0.4;
      rim.color.set(0xd0e0ff);
      rim.intensity = 0.35;
    };
    setSky(skyRef.current, skyRotationRef.current);

    // Soft ground disc so the mesh reads as grounded (Floor checkbox toggles).
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1a1f28,
        roughness: 0.95,
        metalness: 0,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.56;
    ground.visible = showFloorRef.current !== false;
    scene.add(ground);

    let mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.55,
      metalness: 0.08,
    });
    const geometry = previewGeometry(previewShape);
    const mesh = new THREE.Mesh(geometry, mat);
    if (previewShape === 'plane') {
      mesh.position.y = -0.05;
    }
    scene.add(mesh);

    let disposed = false;
    const textures = [];

    const applyDefinition = async () => {
      if (!definition) {
        if (mapUrl) {
          const loader = new THREE.TextureLoader();
          loader.load(mapUrl, (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            textures.push(tex);
            mat.map = tex;
            mat.needsUpdate = true;
          });
        }
        return;
      }

      const resolver = (assetId) => {
        if (!assetId || !getTextureUrl) return null;
        return assetUrl(getTextureUrl(assetId));
      };
      const next = await createThreeMaterial(definition, resolver);
      if (disposed) {
        disposeOwnedMaterial(next);
        return;
      }
      for (const mapKey of [
        'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
        'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'lightMap',
        'matcap', 'gradientMap',
        'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
        'transmissionMap', 'thicknessMap',
        'sheenColorMap', 'sheenRoughnessMap',
        'specularIntensityMap', 'specularColorMap',
        'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap',
      ]) {
        if (next[mapKey]) textures.push(next[mapKey]);
      }
      mesh.material = next;
      disposeOwnedMaterial(mat);
      mat = next;
    };

    void applyDefinition();

    const resize = () => {
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 200;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let capturing = false;
    const tick = () => {
      if (disposed || capturing) return;
      if (previewShape !== 'plane') {
        mesh.rotation.y += 0.006;
      }
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    apiRef.current = {
      setSky,
      setShowFloor(on) {
        ground.visible = on !== false;
      },
      async captureIconPngBlob({ size = MESH_THUMB_SIZE } = {}) {
        if (disposed) throw new Error('Material preview was closed');

        // Pause the live loop and detach the ground disc so it cannot appear in the icon.
        capturing = true;
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        const groundWasInScene = ground.parent === scene;
        if (groundWasInScene) scene.remove(ground);

        const prevPos = camera.position.clone();
        const prevTarget = controls.target.clone();
        const prevAspect = camera.aspect;
        const prevSize = new THREE.Vector2();
        renderer.getSize(prevSize);
        const prevPR = renderer.getPixelRatio();

        try {
          controls.update();
          // Keep the user's view angle, but dolly in and render square so the
          // sphere fills the thumb (wide detail preview left too much padding).
          const target = controls.target.clone();
          const dir = camera.position.clone().sub(target);
          if (dir.lengthSq() < 1e-8) dir.set(1.55, 0.85, 1.85);
          dir.normalize();
          const box = new THREE.Box3().setFromObject(mesh);
          const sphere = box.getBoundingSphere(new THREE.Sphere());
          const radius = Math.max(sphere.radius, 0.05);
          const fill = 0.92;
          const dist = radius / (fill * Math.tan((camera.fov * Math.PI) / 360));
          camera.position.copy(target).add(dir.multiplyScalar(dist));
          camera.lookAt(target);
          camera.aspect = 1;
          camera.updateProjectionMatrix();

          renderer.setPixelRatio(1);
          renderer.setSize(size, size, false);
          renderer.render(scene, camera);

          const blob = await new Promise((resolve, reject) => {
            renderer.domElement.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Failed to encode material icon PNG'))),
              'image/png',
            );
          });
          return blob;
        } finally {
          camera.position.copy(prevPos);
          controls.target.copy(prevTarget);
          camera.aspect = prevAspect;
          camera.updateProjectionMatrix();
          controls.update();
          renderer.setPixelRatio(prevPR);
          renderer.setSize(prevSize.x, prevSize.y, false);
          if (groundWasInScene) scene.add(ground);
          capturing = false;
          if (!disposed && !raf) raf = requestAnimationFrame(tick);
        }
      },
    };

    return () => {
      disposed = true;
      apiRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      mesh.geometry.dispose();
      ground.geometry.dispose();
      disposeOwnedMaterial(ground.material);
      // Instance-owned clones only — shared cache textures are not in `textures`.
      for (const tex of textures) {
        if (!tex?.userData?.bbShared) tex.dispose?.();
      }
      disposeOwnedMaterial(mat);
      stopMeasuringFit();
      detachScaleMarks();
      skyHandle?.dispose();
      studioEnv?.dispose?.();
      scene.environment = null;
      contextGuard.dispose();
      renderer.dispose();
    };
  }, [defKey, color, mapUrl, getTextureUrl, previewShape]);

  useEffect(() => {
    if (lightAzimuth == null || !lightRef.current) return;
    const rad = (Number(lightAzimuth) * Math.PI) / 180;
    const r = 3.2;
    lightRef.current.position.set(Math.cos(rad) * r, 3.2, Math.sin(rad) * r);
    // The PBR panel owns the key direction: re-apply after a Sky Box moves the key.
  }, [lightAzimuth, defKey, sky, skyRotation]);

  return <canvas ref={canvasRef} className="bb-mesh-preview-canvas" />;
});
