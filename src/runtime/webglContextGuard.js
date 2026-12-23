/**
 * WebGL context-loss guard.
 *
 * A browser can drop a WebGL context (GPU reset, too many live contexts, driver
 * crash). Unless `webglcontextlost` is cancelled with preventDefault(), the
 * browser never fires `webglcontextrestored` and the canvas stays dead for good.
 * Three.js re-initialises its own state on restore; this guard only lets that
 * happen and reports it.
 */

/** The newest renderer on each canvas, so releasing an old one never takes the context from its successor. */
const owners = new WeakMap();

/**
 * Give a closed renderer's context back to the browser; call after `renderer.dispose()`. Dispose alone leaves
 * the context alive while anything still references the renderer (three.js listeners on cached textures do).
 * Waits a tick and skips a canvas that is still on the page, because it may be reused.
 */
export function releaseDetachedContext(renderer) {
  const canvas = renderer?.domElement;
  if (!canvas) return;
  setTimeout(() => {
    if (!canvas.isConnected && owners.get(canvas) === renderer) renderer.forceContextLoss?.();
  }, 0);
}

/**
 * @param {{ domElement?: HTMLCanvasElement }} renderer
 * @param {{ onLost?: () => void, onRestored?: () => void }} [handlers]
 * @returns {{ isLost: () => boolean, dispose: () => void }}
 */
export function guardWebGLContext(renderer, handlers = {}) {
  const canvas = renderer?.domElement;
  let lost = false;
  if (!canvas || typeof canvas.addEventListener !== 'function') {
    return { isLost: () => false, dispose() {} };
  }
  owners.set(canvas, renderer);
  const onLost = (event) => {
    event.preventDefault();
    lost = true;
    console.warn('WebGL context lost; waiting for the browser to restore it.');
    handlers.onLost?.();
  };
  const onRestored = () => {
    lost = false;
    handlers.onRestored?.();
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);
  return {
    isLost: () => lost,
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    },
  };
}
