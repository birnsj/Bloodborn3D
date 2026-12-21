import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  DEFAULT_VIEW,
  actualSizeZoom,
  clampPan,
  wheelZoom,
  zoomAbout,
} from './viewTransform.js';

/**
 * Zoom and pan state for the Edit Image preview: mouse wheel zooms about the pointer, dragging the
 * background (or the middle button anywhere) pans. The maths is in viewTransform.js.
 * @param {{ current: HTMLElement | null }} stageRef the element that receives the wheel and drag
 * @param {{ frame: { width: number, height: number }, stage: { w: number, h: number }, ready: boolean }} size
 */
export function useImageEditView(stageRef, { frame, stage, ready, enabled = true }) {
  const [view, setViewState] = useState(DEFAULT_VIEW);
  const viewRef = useRef(view);
  const sizeRef = useRef({ frame, stage });
  const drag = useRef(null);
  useLayoutEffect(() => {
    viewRef.current = view;
    sizeRef.current = { frame, stage };
  });

  const setView = useCallback((next) => {
    const { frame: f, stage: s } = sizeRef.current;
    setViewState(f.width > 0 && s.w > 0 ? clampPan(next, f, s) : next);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !ready || !enabled) return undefined;
    // A native listener: React's onWheel is passive, and a page scroll must not follow the zoom.
    const onWheel = (e) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const anchor = { x: e.clientX - (box.left + box.width / 2), y: e.clientY - (box.top + box.height / 2) };
      setView(wheelZoom(viewRef.current, e.deltaY, anchor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [stageRef, ready, enabled, setView]);

  const onMove = useCallback((e) => {
    const d = drag.current;
    if (!d) return;
    setView({ ...d.view, x: d.view.x + e.clientX - d.startX, y: d.view.y + e.clientY - d.startY });
  }, [setView]);

  // Named so the handler can unregister itself without capturing its own declaration.
  const stop = useCallback(function stopPan() {
    drag.current = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', stopPan);
    window.removeEventListener('pointercancel', stopPan);
  }, [onMove]);

  // Reaches here only from the background: the crop box, its handles and the region layer stop the
  // event first, so they keep their own drags.
  const onStagePointerDown = (e) => {
    if (!enabled) return;
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    drag.current = { startX: e.clientX, startY: e.clientY, view: viewRef.current };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  useLayoutEffect(() => stop, [stop]);

  return {
    view,
    onStagePointerDown,
    setZoom: (zoom) => setView(zoomAbout(viewRef.current, zoom)),
    fit: () => setView(DEFAULT_VIEW),
    actualSize: (realWidth) => setView(zoomAbout(viewRef.current, actualSizeZoom(realWidth, frame.width))),
  };
}
