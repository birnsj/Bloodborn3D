import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cloneLoadedMesh, loadGltfScene } from '../../runtime/meshLoader.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  computePreviewBounds,
  createScaleMarksGroup,
  createSkeletonHelpers,
  disposeOverlayObject,
  groundObjectToFloor,
  meshHasSkeleton,
} from './modelPreviewOverlays.js';
import { PREVIEW_SCALE_MARKS } from './previewScaleMarks.js';

const VIEW_MODES = [
  { id: 'textured', label: 'Textured' },
  { id: 'untextured', label: 'Untextured' },
  { id: 'wireframe', label: 'Wireframe' },
];

/**
 * Orbit / pan / zoom mesh preview for Meshy results with material inspection.
 * Optional Characters overlays: Show Rig (SkeletonHelper) and Metrics height marks.
 */
export function MeshyModelPreview({
  url,
  referenceUrl = null,
  lightIntensity = 1,
  onStats = null,
  enableRigOverlay = false,
  enableScaleMarks = false,
}) {
  const canvasRef = useRef(null);
  const [viewMode, setViewMode] = useState('textured');
  const [light, setLight] = useState(lightIntensity);
  const [showRef, setShowRef] = useState(Boolean(referenceUrl));
  const [showRig, setShowRig] = useState(false);
  const [showScaleMarks, setShowScaleMarks] = useState(Boolean(enableScaleMarks));
  const [hasSkeleton, setHasSkeleton] = useState(false);
  const [stats, setStats] = useState(null);
  const viewModeRef = useRef(viewMode);
  const lightRef = useRef(light);
  const showRigRef = useRef(showRig);
  const showScaleMarksRef = useRef(showScaleMarks);
  const overlaysRef = useRef({ helpers: [], scaleMarks: null, scene: null });

  useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);
  useEffect(() => { lightRef.current = light; }, [light]);
  useEffect(() => { showRigRef.current = showRig; }, [showRig]);
  useEffect(() => { showScaleMarksRef.current = showScaleMarks; }, [showScaleMarks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !url) return undefined;
    setHasSkeleton(false);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);

    // Far plane must clear character framing; skinned Meshy AABBs used to inflate to ~90 m.
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 5000);
    camera.position.set(1.8, 1.4, 2.2);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.target.set(0, 0.4, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 0.95);
    key.position.set(3, 5, 2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8b8d0, 0.35);
    fill.position.set(-2, 2, -3);
    scene.add(fill);

    const grid = new THREE.GridHelper(4, 8, 0x3a4555, 0x2a3038);
    scene.add(grid);

    let root = null;
    let raf = 0;
    let disposed = false;
    const materialBackup = new Map();
    overlaysRef.current = { helpers: [], scaleMarks: null, scene };

    const applyOverlays = () => {
      const { helpers, scaleMarks } = overlaysRef.current;
      const rigOn = showRigRef.current;
      for (const h of helpers) h.visible = rigOn;
      if (scaleMarks) scaleMarks.visible = showScaleMarksRef.current;
    };

    const applyViewMode = () => {
      if (!root) return;
      const mode = viewModeRef.current;
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat, i) => {
          if (!mat) return;
          const keyId = `${obj.uuid}:${i}`;
          if (!materialBackup.has(keyId)) {
            materialBackup.set(keyId, {
              map: mat.map || null,
              normalMap: mat.normalMap || null,
              roughnessMap: mat.roughnessMap || null,
              metalnessMap: mat.metalnessMap || null,
              color: mat.color?.clone?.() || null,
              wireframe: Boolean(mat.wireframe),
            });
          }
          const bak = materialBackup.get(keyId);
          if (mode === 'wireframe') {
            mat.wireframe = true;
            mat.map = null;
            mat.normalMap = null;
            mat.roughnessMap = null;
            mat.metalnessMap = null;
            if (mat.color) mat.color.set(0x9ec5ff);
          } else if (mode === 'untextured') {
            mat.wireframe = false;
            mat.map = null;
            mat.normalMap = null;
            mat.roughnessMap = null;
            mat.metalnessMap = null;
            if (mat.color) mat.color.set(0xc8cdd5);
          } else {
            mat.wireframe = bak.wireframe;
            mat.map = bak.map;
            mat.normalMap = bak.normalMap;
            mat.roughnessMap = bak.roughnessMap;
            mat.metalnessMap = bak.metalnessMap;
            if (mat.color && bak.color) mat.color.copy(bak.color);
          }
          mat.needsUpdate = true;
        });
      });
    };

    const fit = (object, { groundFeet = false } = {}) => {
      const box = computePreviewBounds(object);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getSize(size);
        box.getCenter(center);
      } else {
        size.set(1, 1, 1);
      }
      if (groundFeet) {
        // Feet on the GridHelper plane (y = 0) so Metrics marks match the grid.
        groundObjectToFloor(object, 0);
      } else {
        object.position.sub(center);
      }
      object.updateMatrixWorld(true);
      const framed = computePreviewBounds(object);
      const framedSize = new THREE.Vector3();
      if (!framed.isEmpty()) framed.getSize(framedSize);
      else framedSize.copy(size);
      const midY = framed.isEmpty() ? size.y * 0.5 : (framed.min.y + framed.max.y) * 0.5;
      const maxDim = Math.max(framedSize.x, framedSize.y, framedSize.z, 0.001);
      const dist = Math.min(maxDim * 2.2, 40);
      camera.position.set(dist, midY + dist * 0.45, dist);
      camera.near = Math.max(0.01, dist / 200);
      camera.far = Math.max(5000, dist * 20);
      camera.updateProjectionMatrix();
      controls.target.set(0, midY, 0);
      controls.update();
      return {
        size: framedSize,
        maxDim,
        floorY: framed.isEmpty() ? 0 : framed.min.y,
      };
    };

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

    const tick = () => {
      const intensity = lightRef.current;
      ambient.intensity = 0.35 * intensity;
      key.intensity = 0.95 * intensity;
      fill.intensity = 0.35 * intensity;
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    (async () => {
      try {
        const loaded = await cloneLoadedMesh(url);
        if (!loaded?.root || disposed) {
          if (loaded?.root) disposeObjectTree(loaded.root);
          return;
        }
        root = loaded.root;
        scene.add(root);
        const dims = fit(root, { groundFeet: enableScaleMarks });
        applyViewMode();

        if (disposed) return;
        const skinned = meshHasSkeleton(root);
        setHasSkeleton(skinned);
        if (enableRigOverlay && skinned) {
          const helpers = createSkeletonHelpers(root);
          for (const h of helpers) {
            h.visible = showRigRef.current;
            scene.add(h);
          }
          overlaysRef.current.helpers = helpers;
        }

        if (enableScaleMarks) {
          // Marks are absolute meters above the grid floor (y = 0), not AABB mid.
          const marks = createScaleMarksGroup(0);
          marks.visible = showScaleMarksRef.current;
          scene.add(marks);
          overlaysRef.current.scaleMarks = marks;
        }
        applyOverlays();

        const full = await loadGltfScene(url).catch(() => null);
        const inspected = inspectGltf(root, full?.meta, dims);
        setStats(inspected);
        onStats?.(inspected);
      } catch (err) {
        setStats({ error: err.message || String(err) });
      }
    })();

    const onMode = () => applyViewMode();
    canvas._bbApplyViewMode = onMode;
    canvas._bbApplyOverlays = applyOverlays;

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      const { helpers, scaleMarks } = overlaysRef.current;
      for (const h of helpers) {
        scene.remove(h);
        disposeOverlayObject(h);
      }
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
      }
      overlaysRef.current = { helpers: [], scaleMarks: null, scene: null };
      if (root) {
        scene.remove(root);
        disposeObjectTree(root);
      }
      renderer.dispose();
      materialBackup.clear();
    };
  }, [url, onStats, enableRigOverlay, enableScaleMarks]);

  useEffect(() => {
    canvasRef.current?._bbApplyViewMode?.();
  }, [viewMode]);

  useEffect(() => {
    canvasRef.current?._bbApplyOverlays?.();
  }, [showRig, showScaleMarks]);

  const dimLabel = useMemo(() => {
    if (!stats?.sizeMeters) return null;
    const s = stats.sizeMeters;
    return `${fmt(s.x)} × ${fmt(s.y)} × ${fmt(s.z)} m`;
  }, [stats]);

  return (
    <div className="bb-meshy-preview">
      <div className="bb-meshy-preview__toolbar">
        <div className="bb-seg" role="group" aria-label="View mode">
          {VIEW_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`bb-btn bb-btn--ghost${viewMode === m.id ? ' is-active' : ''}`}
              onClick={() => setViewMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <label className="bb-field bb-field--row bb-meshy-preview__light">
          <span className="bb-muted">Light</span>
          <input
            type="range"
            min={0.2}
            max={2}
            step={0.05}
            value={light}
            onChange={(e) => setLight(Number(e.target.value))}
          />
        </label>
        {referenceUrl && (
          <label className="bb-field bb-field--row">
            <input
              type="checkbox"
              checked={showRef}
              onChange={(e) => setShowRef(e.target.checked)}
            />
            <span className="bb-muted">Source reference</span>
          </label>
        )}
        {enableRigOverlay && (
          <label className="bb-field bb-field--row" {...helpProps('characters.showRig')}>
            <input
              type="checkbox"
              checked={showRig}
              disabled={!hasSkeleton}
              onChange={(e) => setShowRig(e.target.checked)}
            />
            <span className="bb-muted">{hasSkeleton ? 'Show Rig' : 'Show Rig (no skeleton)'}</span>
          </label>
        )}
        {enableScaleMarks && (
          <label className="bb-field bb-field--row" {...helpProps('characters.scaleMarks')}>
            <input
              type="checkbox"
              checked={showScaleMarks}
              onChange={(e) => setShowScaleMarks(e.target.checked)}
            />
            <span className="bb-muted">Scale marks</span>
          </label>
        )}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          onClick={() => {
            // OrbitControls focus via re-fit is handled by remount; nudge target.
            const canvas = canvasRef.current;
            canvas?.dispatchEvent(new Event('bb-focus'));
          }}
          title="Reset framing"
        >
          Focus
        </button>
      </div>
      {enableScaleMarks && showScaleMarks && (
        <ul className="bb-meshy-preview__scale-legend" aria-label="Scale mark legend">
          {PREVIEW_SCALE_MARKS.map((m) => (
            <li key={m.id}>
              <span
                className="bb-meshy-preview__scale-swatch"
                style={{ background: `#${m.color.toString(16).padStart(6, '0')}` }}
              />
              {m.label}
            </li>
          ))}
        </ul>
      )}
      <div className="bb-meshy-preview__stage">
        <canvas ref={canvasRef} className="bb-meshy-preview__canvas" />
        {showRef && referenceUrl && (
          <div className="bb-meshy-preview__ref">
            <img
              src={referenceUrl}
              alt="Source reference"
              draggable={false}
              onContextMenu={suppressNativeImageMenu}
            />
          </div>
        )}
      </div>
      {stats && !stats.error && (
        <dl className="bb-meshy-preview__stats">
          <div><dt>Triangles</dt><dd>{stats.triangles?.toLocaleString?.() ?? stats.triangles}</dd></div>
          <div><dt>Vertices</dt><dd>{stats.vertices?.toLocaleString?.() ?? stats.vertices}</dd></div>
          <div><dt>Meshes</dt><dd>{stats.meshes}</dd></div>
          <div><dt>Materials</dt><dd>{stats.materials}</dd></div>
          <div><dt>Textures</dt><dd>{stats.textures}</dd></div>
          {dimLabel && <div><dt>Size</dt><dd>{dimLabel}</dd></div>}
          {stats.fileBytes != null && (
            <div><dt>File</dt><dd>{formatBytes(stats.fileBytes)}</dd></div>
          )}
          {stats.maps?.length > 0 && (
            <div className="bb-meshy-preview__maps">
              <dt>Maps</dt>
              <dd>{stats.maps.join(', ')}</dd>
            </div>
          )}
        </dl>
      )}
      {stats?.error && <p className="bb-muted">{stats.error}</p>}
    </div>
  );
}

function inspectGltf(root, meta, dims) {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  const materials = new Set();
  const textures = new Set();
  const maps = new Set();

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    meshes += 1;
    const geo = obj.geometry;
    if (geo) {
      const idx = geo.index;
      const pos = geo.attributes?.position;
      if (idx) triangles += idx.count / 3;
      else if (pos) triangles += pos.count / 3;
      if (pos) vertices += pos.count;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      materials.add(mat.uuid);
      for (const [slot, label] of [
        ['map', 'baseColor'],
        ['normalMap', 'normal'],
        ['roughnessMap', 'roughness'],
        ['metalnessMap', 'metalness'],
        ['emissiveMap', 'emissive'],
        ['aoMap', 'ao'],
      ]) {
        if (mat[slot]) {
          textures.add(mat[slot].uuid || mat[slot].id || label);
          maps.add(label);
        }
      }
    });
  });

  return {
    triangles: Math.round(triangles),
    vertices: Math.round(vertices),
    meshes,
    materials: materials.size,
    textures: textures.size,
    maps: [...maps],
    sizeMeters: dims?.size
      ? { x: dims.size.x, y: dims.size.y, z: dims.size.z }
      : meta?.boundingBoxMeters || null,
    fileBytes: meta?.bytes ?? null,
  };
}

function fmt(n) {
  return Number(n).toFixed(2);
}

function formatBytes(n) {
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
