/**
 * Renderer lifecycle shared by the editor previews: create, resize, frame loop, teardown.
 *
 * A preview builds its scene, registers what it must free with `own`, and calls `dispose` from its effect
 * cleanup. Teardown stops the loop and resize observer first, frees owned things newest-first, then the renderer.
 */
import * as THREE from 'three';
import { guardWebGLContext, releaseDetachedContext } from '../../runtime/webglContextGuard.js';

/**
 * @param {object} [options]
 * @param {HTMLElement|null} [options.container] the renderer's canvas is appended here and removed on dispose
 * @param {HTMLCanvasElement|null} [options.canvas] an existing canvas to render into instead
 * @param {number} [options.maxPixelRatio]
 * @param {boolean} [options.alpha]
 * @param {boolean} [options.preserveDrawingBuffer]
 */
export function createPreviewHost({
  container = null,
  canvas = null,
  maxPixelRatio = 1.5,
  alpha = false,
  preserveDrawingBuffer = false,
} = {}) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha,
    preserveDrawingBuffer,
    ...(canvas ? { canvas } : {}),
  });
  const contextGuard = guardWebGLContext(renderer);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const element = renderer.domElement;
  if (container) container.appendChild(element);

  const owned = [];
  const observers = [];
  let disposed = false;
  let raf = 0;

  return {
    renderer,
    element,
    get disposed() { return disposed; },

    /** Free `thing` (a function, or anything with `dispose()`) when the host is disposed. */
    own(thing) {
      owned.push(thing);
      return thing;
    },

    /** Call `onResize` now and whenever `target` changes size. */
    observeResize(target, onResize) {
      onResize();
      const observer = new ResizeObserver(() => onResize());
      observer.observe(target);
      observers.push(observer);
    },

    /** Call `onFrame(seconds)` every animation frame until disposed. */
    loop(onFrame) {
      let last = performance.now();
      const tick = () => {
        if (disposed) return;
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        onFrame(dt);
      };
      raf = requestAnimationFrame(tick);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      for (const observer of observers) observer.disconnect();
      for (let i = owned.length - 1; i >= 0; i -= 1) {
        const thing = owned[i];
        // One failing part must not leave the renderer and its context behind.
        try {
          if (typeof thing === 'function') thing();
          else thing?.dispose?.();
        } catch (err) {
          console.warn('[BloodBound] preview teardown failed', err);
        }
      }
      contextGuard.dispose();
      renderer.dispose();
      if (container && element.parentNode === container) container.removeChild(element);
      releaseDetachedContext(renderer);
    },
  };
}
