/** Position and size of the floating window, kept between sessions. */
import { useCallback, useState } from 'react';

const STORAGE_KEY = 'bb.modularPieces.window.v2';
const DEFAULT_GEOMETRY = { x: 40, y: 80, w: 520, h: 640 };
const MIN_W = 480;
const MIN_H = 320;

function readUiScale(element) {
  const app = element?.closest?.('.bb-app');
  const scale = app ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale')) : 1;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** Keep the whole window, and so its close button, on screen. */
function fitToScreen(geometry) {
  const scale = readUiScale(document.querySelector('.bb-app'));
  const screenW = window.innerWidth / scale;
  const screenH = window.innerHeight / scale;
  const maxW = Math.max(320, screenW - 16);
  const maxH = Math.max(240, screenH - 16);
  const w = Math.min(Math.max(geometry.w, Math.min(MIN_W, maxW)), maxW);
  const h = Math.min(Math.max(geometry.h, Math.min(MIN_H, maxH)), maxH);
  return {
    w,
    h,
    x: Math.max(8, Math.min(geometry.x, screenW - w - 8)),
    y: Math.max(8, Math.min(geometry.y, screenH - h - 8)),
  };
}

function load() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (saved && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(saved[k]))) {
      return fitToScreen(saved);
    }
  } catch {
    /* use the default */
  }
  return fitToScreen(DEFAULT_GEOMETRY);
}

export function useWindowGeometry({ allowMove, allowResize }) {
  const [geometry, setGeometry] = useState(load);

  const drag = useCallback((event, apply) => {
    event.preventDefault();
    const scale = readUiScale(event.currentTarget);
    const startX = event.clientX;
    const startY = event.clientY;
    let latest = null;
    const onMove = (e) => {
      latest = apply((e.clientX - startX) / scale, (e.clientY - startY) / scale);
      setGeometry(latest);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        if (latest) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(latest));
      } catch {
        /* geometry is a convenience only */
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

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
      w: Math.max(MIN_W, Math.round(geometry.w + dx)),
      h: Math.max(MIN_H, Math.round(geometry.h + dy)),
    }));
  }, [allowResize, drag, geometry]);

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
