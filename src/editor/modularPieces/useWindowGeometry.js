/** Position and size of the floating window, kept between sessions. */
import { useCallback, useState } from 'react';
import { readUiScale } from '../../ui/uiScale.js';
import { usePointerDrag } from '../../ui/pointerDrag.js';

const STORAGE_KEY = 'bb.modularPieces.window.v2';
const DEFAULT_GEOMETRY = { x: 40, y: 80, w: 520, h: 640 };
const MIN_W = 480;
const MIN_H = 320;

/** Keep the whole window, and so its close button, on screen. */
function fitToScreen(geometry, minW, minH) {
  const scale = readUiScale(document.querySelector('.bb-app'));
  const screenW = window.innerWidth / scale;
  const screenH = window.innerHeight / scale;
  const maxW = Math.max(320, screenW - 16);
  const maxH = Math.max(240, screenH - 16);
  const w = Math.min(Math.max(geometry.w, Math.min(minW, maxW)), maxW);
  const h = Math.min(Math.max(geometry.h, Math.min(minH, maxH)), maxH);
  return {
    w,
    h,
    x: Math.max(8, Math.min(geometry.x, screenW - w - 8)),
    y: Math.max(8, Math.min(geometry.y, screenH - h - 8)),
  };
}

function load(storageKey, defaultGeometry, minW, minH) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    if (saved && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(saved[k]))) {
      return fitToScreen(saved, minW, minH);
    }
  } catch {
    /* use the default */
  }
  return fitToScreen(defaultGeometry, minW, minH);
}

export function useWindowGeometry({
  allowMove,
  allowResize,
  storageKey = STORAGE_KEY,
  defaultGeometry = DEFAULT_GEOMETRY,
  minW = MIN_W,
  minH = MIN_H,
}) {
  const [geometry, setGeometry] = useState(() => load(storageKey, defaultGeometry, minW, minH));
  const startDrag = usePointerDrag();

  const drag = useCallback((event, apply) => {
    event.preventDefault();
    const scale = readUiScale(event.currentTarget);
    const startX = event.clientX;
    const startY = event.clientY;
    let latest = null;
    startDrag({
      onMove: (e) => {
        latest = apply((e.clientX - startX) / scale, (e.clientY - startY) / scale);
        setGeometry(latest);
      },
      onEnd: () => {
        try {
          if (latest) window.localStorage.setItem(storageKey, JSON.stringify(latest));
        } catch {
          /* geometry is a convenience only */
        }
      },
    });
  }, [startDrag, storageKey]);

  const onDragStart = useCallback((event) => {
    if (event.button !== 0 || !allowMove) return;
    drag(event, (dx, dy) => ({
      ...geometry,
      // Keep the title bar reachable.
      x: Math.max(120 - geometry.w, geometry.x + dx),
      y: Math.max(0, geometry.y + dy),
    }));
  }, [allowMove, drag, geometry]);

  const onResizeStart = useCallback((event) => {
    if (event.button !== 0 || !allowResize) return;
    event.stopPropagation();
    drag(event, (dx, dy) => ({
      ...geometry,
      w: Math.max(minW, Math.round(geometry.w + dx)),
      h: Math.max(minH, Math.round(geometry.h + dy)),
    }));
  }, [allowResize, drag, geometry, minH, minW]);

  return {
    style: {
      left: `${geometry.x}px`,
      top: `${geometry.y}px`,
      width: `${geometry.w}px`,
      height: `${geometry.h}px`,
    },
    onDragStart,
    onResizeStart,
  };
}
