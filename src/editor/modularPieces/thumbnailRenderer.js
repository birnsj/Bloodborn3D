/**
 * One offscreen WebGL renderer shared by every row. Each draw is copied into that row's
 * 2D canvas, so a long list never creates more than one WebGL context.
 */

import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { measureTexture, normalizeGridSettings } from '../../materials/modularGridSpec.js';
import { createModularPieceGeometry } from '../../runtime/modularPieceGeometry.js';
import { createMeasureTextureCanvas } from './measureTextureCanvas.js';
import { getMeasurePreviewCanvas, subscribeMeasureMaps } from './measurePreviewMaps.js';

export const THUMBNAIL_SIZE_PX = 192;
/** Preview textures are smaller than exported ones; a thumbnail cannot show the difference. */
const PREVIEW_TEXTURE_MAX_PX = 512;
const MAX_CACHED_TEXTURES = 24;
/** True isometric: 45° around Y, and elevation atan(1/√2) so the three axes match. */
export const ISOMETRIC_YAW = Math.PI / 4;
export const ISOMETRIC_ELEVATION = Math.atan(Math.SQRT1_2);
const ORBIT_ELEVATION = 0.5;
/** Quarter turn used by the preview Rotate button. */
export const PREVIEW_YAW_STEP = Math.PI / 2;

/**
 * Extra yaw so each shape presents the same near corner to the isometric camera.
 * The ramp slope faces -Z and the corner opens toward +X+Z, opposite the box faces.
 */
export function previewYaw(shape) {
  if (shape === 'ramp' || shape === 'corner' || shape === 'wedge') return ISOMETRIC_YAW + Math.PI;
  return ISOMETRIC_YAW;
}

/**
 * The handle the window holds: the WebGL context is created on the first draw and can be
 * released while the window is hidden. Rows keep the 2D copies they already have.
 */
export function createLazyThumbnailRenderer(onUnavailable, create = createThumbnailRenderer) {
  let inner = null;
  let failed = false;
  return {
    draw(target, row, view) {
      if (failed) return;
      inner ||= create();
      if (!inner) {
        failed = true;
        onUnavailable?.();
        return;
      }
      inner.draw(target, row, view);
    },
    release() {
      inner?.dispose();
      inner = null;
    },
  };
}

/** @returns {null | { draw: Function, dispose: Function }} null when WebGL is unavailable. */
export function createThumbnailRenderer() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setSize(THUMBNAIL_SIZE_PX, THUMBNAIL_SIZE_PX, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x50555f, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1000);
  const isoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
  const textures = new Map();
  // Kept for the renderer's life: disposing a material releases its shader, which then recompiles.
  const surface = () => new THREE.MeshStandardMaterial({
    roughness: 0.85,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const solidMaterial = surface();
  const gridMaterial = surface();
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x0b0d10 });

  const unsubscribeMaps = subscribeMeasureMaps(() => {
    for (const texture of textures.values()) texture.dispose();
    textures.clear();
  });

  const textureFor = (grid) => {
    const measure = measureTexture(normalizeGridSettings(grid).measure);
    if (!measure) return null;
    const saved = getMeasurePreviewCanvas(measure.id);
    const key = saved ? `saved:${measure.id}` : `drawn:${measure.id}`;
    let texture = textures.get(key);
    if (texture) return texture;
    const canvas = saved || createMeasureTextureCanvas(grid, document, PREVIEW_TEXTURE_MAX_PX);
    if (!canvas) return null;
    texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const scale = measure.uvScale ?? 1;
    texture.repeat.set(scale, scale);
    textures.set(key, texture);
    if (textures.size > MAX_CACHED_TEXTURES) {
      const [oldest, stale] = textures.entries().next().value;
      stale.dispose();
      textures.delete(oldest);
    }
    return texture;
  };

  return {
    draw(target, row, view = {}) {
      const context = target?.getContext('2d');
      if (!context) return;
      const size = Math.max(target.width || THUMBNAIL_SIZE_PX, target.height || THUMBNAIL_SIZE_PX);
      if (renderer.domElement.width !== size || renderer.domElement.height !== size) {
        renderer.setSize(size, size, false);
      }
      context.clearRect(0, 0, target.width, target.height);
      const geometry = createModularPieceGeometry(row);
      if (!geometry) return;

      const map = textureFor(row.grid);
      const material = map ? gridMaterial : solidMaterial;
      material.map = map;
      material.color.set(row.color);
      const mesh = new THREE.Mesh(geometry, material);
      const edgeGeometry = new THREE.EdgesGeometry(geometry, 20);
      const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
      scene.add(mesh, edges);

      const isometric = view.isometric !== false;
      const yaw = Number.isFinite(view.yaw) ? view.yaw : ISOMETRIC_YAW;
      const elevation = isometric ? ISOMETRIC_ELEVATION : ORBIT_ELEVATION;
      const { center, radius } = geometry.boundingSphere;
      const fit = Math.max(radius, toMeters(1)) / Math.sin((camera.fov * Math.PI) / 360);
      const active = isometric ? isoCamera : camera;
      active.position.set(
        center.x + Math.sin(yaw) * Math.cos(elevation) * fit,
        center.y + Math.sin(elevation) * fit,
        center.z + Math.cos(yaw) * Math.cos(elevation) * fit,
      );
      if (isometric) {
        const half = Math.max(radius, toMeters(1)) * 1.2;
        isoCamera.left = -half;
        isoCamera.right = half;
        isoCamera.top = half;
        isoCamera.bottom = -half;
        isoCamera.near = fit / 100;
        isoCamera.far = fit * 4;
      } else {
        camera.near = fit / 100;
        camera.far = fit * 4;
      }
      active.updateProjectionMatrix();
      active.lookAt(center);
      renderer.render(scene, active);
      context.drawImage(renderer.domElement, 0, 0, size, size, 0, 0, target.width, target.height);

      scene.remove(mesh, edges);
      geometry.dispose();
      edgeGeometry.dispose();
    },

    dispose() {
      unsubscribeMaps();
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
      solidMaterial.dispose();
      gridMaterial.dispose();
      edgeMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
