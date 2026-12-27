import { useEffect, useRef } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneView } from '../../runtime/SceneView.js';

/** Isolated SceneView for the Prefab Editor owned map. */
export function PrefabEditorPreview({ world, revision, selectedActorIds, assetResolver }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const canvas = document.createElement('canvas');
    canvas.className = 'bb-prefab-editor__canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    let view = null;
    let controls = null;
    let ro = null;
    let raf = 0;
    try {
      view = new SceneView({ canvas, editMode: true });
      viewRef.current = view;
      if (assetResolver) view.setAssetResolver(assetResolver);
      controls = new OrbitControls(view.camera, canvas);
      controls.enableDamping = true;
      controls.target.set(0, 50, 0);
      view.camera.position.set(180, 140, 180);
      controls.update();

      const resize = () => {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        view.setSize(w, h);
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      const tick = () => {
        raf = requestAnimationFrame(tick);
        controls.update();
        view.render?.();
      };
      tick();
    } catch {
      view = null;
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      controls?.dispose?.();
      try { view?.dispose?.(); } catch { /* ignore */ }
      viewRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [assetResolver]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !world) return;
    if (assetResolver && view.assetResolver !== assetResolver) {
      view.setAssetResolver(assetResolver);
    }
    view.syncFromWorld(world);
    view.setSelection?.(selectedActorIds || [], world);
  }, [world, revision, selectedActorIds, assetResolver]);

  return <div ref={hostRef} className="bb-prefab-editor__viewport" />;
}
