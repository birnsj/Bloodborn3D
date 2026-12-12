import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { applyTextureSampling, isCompressedTexturePath } from '../../assets/textureSampling.js';
import { loadTexture } from '../../runtime/materialFactory.js';
import { isSharedGpuResource, markOwnedGpuResource } from '../../runtime/gpuResources.js';
import { DEFAULT_GRID_EDITOR_UNITS } from '../../core/units.js';
import {
  createTextureUnitGrid,
  orthoHalfExtents,
  textureTileMeters,
} from './texturePreviewUnitGrid.js';

/** Compact inspector framing (plane is 2×2). */
const COMPACT_HALF = 1.2;
/** Unit-grid mode: plane is 1 m × 1 m (one UV tile). */
const UNIT_HALF = 0.65;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 32;
const PAN_SPEED = 0.035;

/**
 * Live tiled preview of texture sampling / transform / channel isolation.
 * Draft sampler/transform settings are applied on an owned clone so the shared
 * materialFactory cache is not mutated until TextureInspector Apply.
 *
 * When `navigable`, supports WASD / LMB-drag pan, wheel zoom, and resetView via viewApiRef.
 * When `showUnitGrid`, preview space is meters (1 UV tile = 100 eu = 1 m) with the
 * construction grid overlaid so tiling lines up with level geometry.
 */
export function TexturePreviewCanvas({
  url,
  path,
  sampler,
  transform,
  channelView = 'rgba',
  compressed = false,
  maxAnisotropy = 8,
  onProbeSize,
  navigable = false,
  viewApiRef = null,
  showUnitGrid = false,
  gridSizeEditorUnits = DEFAULT_GRID_EDITOR_UNITS,
}) {
  const mountRef = useRef(null);
  const sharedRef = useRef(null);
  const cloneRef = useRef(null);
  const apiRef = useRef({});

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !url) return undefined;

    let disposed = false;
    const unitMode = Boolean(showUnitGrid);
    const defaultHalf = unitMode ? UNIT_HALF : COMPACT_HALF;
    const planeSize = unitMode ? textureTileMeters() : 2;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1e24);
    const camera = new THREE.OrthographicCamera(-defaultHalf, defaultHalf, defaultHalf, -defaultHalf, 0.1, 10);
    camera.position.z = 2;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // updateStyle true so canvas CSS matches the mount box; false left the
    // buffer-sized canvas overflowing (and covering stats) at devicePixelRatio > 1.
    renderer.setSize(el.clientWidth || 280, el.clientHeight || 180, true);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    const geo = new THREE.PlaneGeometry(planeSize, planeSize, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    let grid = null;
    const rebuildGrid = (gridEu) => {
      if (!unitMode) return;
      if (grid) {
        scene.remove(grid);
        grid.geometry?.dispose?.();
        grid.material?.dispose?.();
        grid = null;
      }
      grid = createTextureUnitGrid(gridEu);
      scene.add(grid);
    };
    rebuildGrid(gridSizeEditorUnits);

    const makeChannelShader = (mode) => new THREE.ShaderMaterial({
      uniforms: {
        map: { value: null },
        mode: { value: mode },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D map;
        uniform int mode;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(map, vUv);
          float v = mode == 0 ? c.r : mode == 1 ? c.g : mode == 2 ? c.b : c.a;
          gl_FragColor = vec4(v, v, v, 1.0);
        }
      `,
      toneMapped: false,
    });

    const channelMats = {
      r: makeChannelShader(0),
      g: makeChannelShader(1),
      b: makeChannelShader(2),
      a: makeChannelShader(3),
    };

    const view = { x: 0, y: 0, zoom: 1 };
    let viewAspect = 1;

    const readAspect = () => {
      const w = Math.max(1, el.clientWidth || 280);
      const h = Math.max(1, el.clientHeight || 180);
      return w / h;
    };

    const frustumHalves = () => orthoHalfExtents(defaultHalf / view.zoom, viewAspect);

    const applyView = () => {
      const { halfX, halfY } = frustumHalves();
      camera.left = -halfX;
      camera.right = halfX;
      camera.top = halfY;
      camera.bottom = -halfY;
      camera.position.x = view.x;
      camera.position.y = view.y;
      camera.updateProjectionMatrix();
    };

    const render = () => {
      if (!disposed) renderer.render(scene, camera);
    };

    const applyChannel = (tex) => {
      const ch = apiRef.current.channelView || 'rgba';
      if (ch === 'rgba') {
        mesh.material = mat;
        mat.map = tex;
        mat.needsUpdate = true;
        return;
      }
      const sm = channelMats[ch] || channelMats.r;
      sm.uniforms.map.value = tex;
      mesh.material = sm;
    };

    const disposeClone = () => {
      const tex = cloneRef.current;
      cloneRef.current = null;
      if (tex && !isSharedGpuResource(tex)) {
        tex.dispose?.();
      }
    };

    const paintFromShared = (shared) => {
      if (!shared || disposed) return;
      disposeClone();
      const clone = markOwnedGpuResource(shared.clone());
      applyTextureSampling(clone, {
        sampler: apiRef.current.sampler,
        transform: apiRef.current.transform,
        role: 'color',
        maxAnisotropy: apiRef.current.maxAnisotropy,
        compressed: clone.isCompressedTexture,
      });
      // Preview tiling: show wrap by using a slightly larger UV plane via repeat already on clone.
      cloneRef.current = clone;
      applyChannel(clone);
      render();
    };

    const resetView = () => {
      view.x = 0;
      view.y = 0;
      view.zoom = 1;
      applyView();
      render();
    };

    apiRef.current = {
      sampler,
      transform,
      maxAnisotropy,
      channelView,
      paintFromShared,
      applyChannel,
      render,
      resetView,
      rebuildGrid: (gridEu) => {
        rebuildGrid(gridEu);
        render();
      },
    };

    if (viewApiRef) {
      viewApiRef.current = { resetView };
    }

    (async () => {
      // Load once with identity meta so draft edits do not create unbounded cache keys.
      const shared = await loadTexture(url, {
        meta: {},
        role: 'color',
        maxAnisotropy: 16,
        compressed: compressed || isCompressedTexturePath(path || url),
        renderer,
      });
      if (disposed || !shared) return;
      sharedRef.current = shared;
      const img = shared.image;
      const w = img?.width || img?.videoWidth || shared.source?.data?.width || 0;
      const h = img?.height || img?.videoHeight || shared.source?.data?.height || 0;
      if (w && h) onProbeSize?.(w, h);
      paintFromShared(shared);
    })();

    const onResize = () => {
      if (!el) return;
      renderer.setSize(el.clientWidth || 280, el.clientHeight || 180, true);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      viewAspect = readAspect();
      applyView();
      render();
    };
    viewAspect = readAspect();
    applyView();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    const cleanups = [];
    if (navigable) {
      el.classList.add('bb-texture-preview--navigable');
      const keys = new Set();
      let hovered = false;
      let raf = 0;
      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      const isTypingTarget = (target) => {
        if (!target || !(target instanceof Element)) return false;
        const tag = target.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
      };

      const tick = () => {
        raf = 0;
        if (disposed) return;
        let dx = 0;
        let dy = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) dy += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
        if (dx || dy) {
          const step = (PAN_SPEED * defaultHalf) / view.zoom;
          view.x += dx * step;
          view.y += dy * step;
          applyView();
          render();
          raf = requestAnimationFrame(tick);
        }
      };

      const ensureTick = () => {
        if (!raf && keys.size) raf = requestAnimationFrame(tick);
      };

      const onKeyDown = (e) => {
        if (!hovered && !dragging) return;
        if (isTypingTarget(e.target)) return;
        const code = e.code;
        if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          return;
        }
        e.preventDefault();
        keys.add(code);
        ensureTick();
      };

      const onKeyUp = (e) => {
        keys.delete(e.code);
      };

      const clientToWorldDelta = (cx, cy, px, py) => {
        const rect = el.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        const { halfX, halfY } = frustumHalves();
        const worldPerPxX = (halfX * 2) / w;
        const worldPerPxY = (halfY * 2) / h;
        return {
          dx: -(cx - px) * worldPerPxX,
          dy: (cy - py) * worldPerPxY,
        };
      };

      const onPointerDown = (e) => {
        if (e.button !== 0) return;
        dragging = true;
        hovered = true;
        lastX = e.clientX;
        lastY = e.clientY;
        el.setPointerCapture?.(e.pointerId);
        e.preventDefault();
      };

      const onPointerMove = (e) => {
        if (!dragging) return;
        const { dx, dy } = clientToWorldDelta(e.clientX, e.clientY, lastX, lastY);
        lastX = e.clientX;
        lastY = e.clientY;
        view.x += dx;
        view.y += dy;
        applyView();
        render();
      };

      const onPointerUp = (e) => {
        if (!dragging) return;
        dragging = false;
        try {
          el.releasePointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
      };

      const onPointerEnter = () => {
        hovered = true;
      };

      const onPointerLeave = () => {
        if (!dragging) {
          hovered = false;
          keys.clear();
        }
      };

      const onWheel = (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
        if (next === view.zoom) return;
        // Zoom toward cursor.
        const rect = el.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ndcY = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
        const before = frustumHalves();
        const worldX = view.x + ndcX * before.halfX;
        const worldY = view.y + ndcY * before.halfY;
        view.zoom = next;
        const after = frustumHalves();
        view.x = worldX - ndcX * after.halfX;
        view.y = worldY - ndcY * after.halfY;
        applyView();
        render();
      };

      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointercancel', onPointerUp);
      el.addEventListener('pointerenter', onPointerEnter);
      el.addEventListener('pointerleave', onPointerLeave);
      el.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);

      cleanups.push(() => {
        if (raf) cancelAnimationFrame(raf);
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointercancel', onPointerUp);
        el.removeEventListener('pointerenter', onPointerEnter);
        el.removeEventListener('pointerleave', onPointerLeave);
        el.removeEventListener('wheel', onWheel);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        el.classList.remove('bb-texture-preview--navigable');
      });
    }

    return () => {
      disposed = true;
      ro.disconnect();
      cleanups.forEach((fn) => fn());
      if (viewApiRef && viewApiRef.current?.resetView === resetView) {
        viewApiRef.current = null;
      }
      if (grid) {
        scene.remove(grid);
        grid.geometry?.dispose?.();
        grid.material?.dispose?.();
        grid = null;
      }
      disposeClone();
      geo.dispose();
      mat.dispose();
      Object.values(channelMats).forEach((m) => m.dispose?.());
      contextGuard.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      sharedRef.current = null;
    };
    // Mount once per url/path/compressed/unit mode — draft sampler updates use the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, path, compressed, onProbeSize, navigable, viewApiRef, showUnitGrid]);

  useEffect(() => {
    apiRef.current.sampler = sampler;
    apiRef.current.transform = transform;
    apiRef.current.maxAnisotropy = maxAnisotropy;
    apiRef.current.channelView = channelView;
    if (sharedRef.current && apiRef.current.paintFromShared) {
      apiRef.current.paintFromShared(sharedRef.current);
    }
  }, [sampler, transform, channelView, maxAnisotropy]);

  useEffect(() => {
    if (!showUnitGrid) return;
    apiRef.current.rebuildGrid?.(gridSizeEditorUnits);
  }, [showUnitGrid, gridSizeEditorUnits]);

  return (
    <div
      className={`bb-texture-preview${navigable ? ' bb-texture-preview--navigable' : ''}${showUnitGrid ? ' bb-texture-preview--unit-grid' : ''}`}
      ref={mountRef}
      aria-label="Texture preview"
    />
  );
}
