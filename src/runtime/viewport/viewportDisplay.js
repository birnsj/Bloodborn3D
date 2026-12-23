import * as THREE from 'three';
import { normalizeDisplayMode } from './viewportPrefs.js';

/** Surface maps hidden by Untextured. Scene environment maps stay so lighting still reads. */
const SURFACE_MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'displacementMap',
  'alphaMap',
  'lightMap',
  'specularMap',
  'gradientMap',
  'matcap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
];

function snapshotSurfaceMaps(mat) {
  const maps = {};
  for (const key of SURFACE_MAP_KEYS) {
    if (key in mat) maps[key] = mat[key] ?? null;
  }
  return maps;
}

function clearSurfaceMaps(mat) {
  let changed = false;
  for (const key of SURFACE_MAP_KEYS) {
    if (key in mat && mat[key]) {
      mat[key] = null;
      changed = true;
    }
  }
  if (changed) mat.needsUpdate = true;
}

function restoreSurfaceMaps(mat, maps) {
  if (!maps) return;
  let changed = false;
  for (const key of Object.keys(maps)) {
    if (mat[key] !== maps[key]) {
      mat[key] = maps[key];
      changed = true;
    }
  }
  if (changed) mat.needsUpdate = true;
}

/**
 * Edit-only content that still follows Lit / Unlit / Wireframe / … (NpcCharacter meshes,
 * and any future actor preview that is hidden in Game View but is not a gizmo).
 * Helpers (spawn arrows, light icons, selection chrome) stay plain `editorOnly` and are skipped.
 */
export function stampViewportDisplayContent(obj) {
  if (obj) obj.userData.viewportDisplayContent = true;
}

export function participatesInViewportDisplay(obj) {
  if (!obj) return false;
  if (obj.userData?.viewportDisplayContent) return true;
  return !obj.userData?.editorOnly;
}

/**
 * Temporarily override materials/lights for one display-mode render pass.
 * Call restoreDisplayMode after renderer.render.
 *
 * Wireframe uses silhouette EdgesGeometry overlays — not material.wireframe —
 * so brushes don't show triangulation diagonals / moiré soup.
 */
export function applyDisplayMode(scene, lights, mode) {
  const display = normalizeDisplayMode(mode);
  const state = {
    display,
    materials: [],
    lights: [],
    edgesVisible: [],
    objectVisibility: [],
    noop: false,
  };
  // Meshes can share a material (stair steps do). Only the first visit sees the authored values.
  const snapshotted = new Set();

  // Lit uses authored materials/lights — skip the full scene traverse.
  // Non-lit modes still walk the scene; restoreDisplayMode is a no-op for this state.
  if (display === 'lit') {
    state.noop = true;
    return state;
  }

  if (lights) {
    for (const light of lights) {
      if (!light) continue;
      state.lights.push({ light, intensity: light.intensity, visible: light.visible });
      if (display === 'unlit' || display === 'wireframe') {
        light.intensity = 0;
        if ('visible' in light) light.visible = false;
      }
    }
  }

  scene.traverse((obj) => {
    if (obj.userData?.viewportEdgesOverlay) {
      state.edgesVisible.push({ obj, visible: obj.visible });
      obj.visible = display === 'solid-edges' || display === 'wireframe';
      return;
    }

    // Light range spheres etc. become unreadable noise in wireframe.
    if (obj.userData?.denseWireHelper) {
      state.objectVisibility.push({ obj, visible: obj.visible });
      if (display === 'wireframe') obj.visible = false;
      return;
    }

    if (!obj.isMesh && !obj.isLineSegments && !obj.isLine) return;
    if (!participatesInViewportDisplay(obj)) return;

    // Brushes with EdgesGeometry overlays: hide faces via material.visible (keep the
    // mesh Object3D visible so selection tint children still draw). Character / stamped
    // content and preview meshes without silhouette edges use untextured material.wireframe
    // (EdgesGeometry on high-poly hair is scribble; Skybox/Characters previews have no edges).
    const denseContent = Boolean(obj.userData?.viewportDisplayContent);
    const hasBrushEdges = Boolean(obj.userData?.viewportEdgesOverlayChild);
    const useWireCage = denseContent || (obj.isMesh && !hasBrushEdges);
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const mat of mats) {
      if (!mat) continue;
      if (!snapshotted.has(mat)) {
        snapshotted.add(mat);
        state.materials.push({
          mat,
          wireframe: mat.wireframe,
          visible: mat.visible,
          color: mat.color?.clone?.() || null,
          maps: snapshotSurfaceMaps(mat),
          emissive: mat.emissive?.clone?.() || null,
          envMapIntensity: mat.envMapIntensity,
          flatShading: mat.flatShading,
        });
      }

      if (display === 'wireframe' && useWireCage && obj.isMesh) {
        // Untextured line cage — same tone as brush edge overlays; no maps.
        mat.wireframe = true;
        if (mat.color) mat.color.setHex(0xc8d0d8);
        clearSurfaceMaps(mat);
        if (mat.emissive) mat.emissive.setHex(0x000000);
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0;
      } else if (display === 'wireframe' && obj.isMesh) {
        // Brush faces off; LineSegments (GridHelper, axes) are skipped above.
        mat.visible = false;
      } else if (display === 'unlit') {
        mat.wireframe = false;
        if (mat.emissive) {
          if (mat.color) mat.emissive.copy(mat.color);
          else mat.emissive.setHex(0xffffff);
        }
        if (mat.map && 'emissiveMap' in mat) mat.emissiveMap = mat.map;
      } else if (display === 'untextured') {
        mat.wireframe = false;
        clearSurfaceMaps(mat);
      } else if (display === 'solid-edges') {
        mat.wireframe = false;
      } else {
        // lit — leave as authored; ensure wireframe off if we toggled earlier in same frame
        mat.wireframe = false;
      }
    }
  });

  return state;
}

export function restoreDisplayMode(state) {
  if (!state) return;
  for (const entry of state.lights) {
    entry.light.intensity = entry.intensity;
    if ('visible' in entry.light) entry.light.visible = entry.visible;
  }
  for (const entry of state.materials) {
    const { mat } = entry;
    mat.wireframe = entry.wireframe;
    if (entry.visible != null) mat.visible = entry.visible;
    if (entry.color && mat.color) mat.color.copy(entry.color);
    restoreSurfaceMaps(mat, entry.maps);
    if (entry.emissive && mat.emissive) mat.emissive.copy(entry.emissive);
    if ('envMapIntensity' in mat && entry.envMapIntensity != null) {
      mat.envMapIntensity = entry.envMapIntensity;
    }
    if ('flatShading' in mat && entry.flatShading != null) {
      mat.flatShading = entry.flatShading;
    }
  }
  for (const entry of state.edgesVisible) {
    entry.obj.visible = entry.visible;
  }
  for (const entry of state.objectVisibility || []) {
    entry.obj.visible = entry.visible;
  }
}

/**
 * Ensure a mesh has a sibling EdgesGeometry overlay tagged for solid-edges / wireframe.
 * Skipped for stamped character content — high-poly EdgesGeometry reads as scribble; those
 * meshes use material.wireframe in Wireframe view instead.
 */
export function ensureEdgesOverlay(mesh, parentGroup) {
  if (!mesh?.isMesh || !mesh.geometry) return null;
  if (mesh.userData?.viewportDisplayContent) {
    // Drop a leftover overlay from an earlier pass that stamped after edges were built.
    const stale = mesh.userData.viewportEdgesOverlayChild;
    if (stale) {
      if (stale.parent) stale.parent.remove(stale);
      stale.geometry?.dispose?.();
      stale.material?.dispose?.();
      mesh.userData.viewportEdgesOverlayChild = null;
    }
    return null;
  }
  if (mesh.userData.viewportEdgesOverlayChild) return mesh.userData.viewportEdgesOverlayChild;
  const edges = new THREE.EdgesGeometry(mesh.geometry, 30);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xc8d0d8, transparent: true, opacity: 0.9 }),
  );
  line.userData.viewportEdgesOverlay = true;
  line.userData.editorOnly = true;
  line.visible = false;
  line.position.copy(mesh.position);
  line.quaternion.copy(mesh.quaternion);
  line.scale.copy(mesh.scale);
  const host = parentGroup || mesh.parent;
  if (host) host.add(line);
  else mesh.add(line);
  mesh.userData.viewportEdgesOverlayChild = line;
  return line;
}
