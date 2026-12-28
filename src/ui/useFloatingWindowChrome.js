import { useCallback, useEffect, useRef, useState } from 'react';
import {
  removeMinimizedWindow,
  upsertMinimizedWindow,
} from './minimizedWindowTrayStore.js';
import { readUiScale } from './uiScale.js';

const DEFAULT_MARGIN = 8;

function fillHostStyle(host, margin) {
  const hw = host?.clientWidth
    ?? (typeof window !== 'undefined' ? window.innerWidth : 800);
  const hh = host?.clientHeight
    ?? (typeof window !== 'undefined' ? window.innerHeight : 600);
  return {
    top: `${margin}px`,
    left: `${margin}px`,
    right: 'auto',
    bottom: 'auto',
    width: `${Math.max(200, hw - margin * 2)}px`,
    height: `${Math.max(80, hh - margin * 2)}px`,
  };
}

/**
 * Maximized float style. Hosts that are the app shell inset to `.bb-workspace`
 * so the title-bar buttons stay below the menubar and workspace bar.
 * Dock hosts already sit in the workspace and keep the simple fill.
 *
 * @param {HTMLElement | { clientWidth?: number, clientHeight?: number } | null | undefined} host
 * @param {number} [margin]
 */
export function maximizedFloatingStyle(host, margin = DEFAULT_MARGIN) {
  const fill = fillHostStyle(host, margin);
  if (!host?.classList?.contains?.('bb-app') || typeof host.querySelector !== 'function') {
    return fill;
  }
  const workspace = host.querySelector('.bb-workspace');
  if (
    !workspace
    || typeof host.getBoundingClientRect !== 'function'
    || typeof workspace.getBoundingClientRect !== 'function'
  ) {
    return fill;
  }
  const scale = readUiScale(host) || 1;
  const hostRect = host.getBoundingClientRect();
  const workRect = workspace.getBoundingClientRect();
  if (!(hostRect.width > 0 && hostRect.height > 0 && workRect.width > 0 && workRect.height > 0)) {
    return fill;
  }
  const left = Math.round((workRect.left - hostRect.left) / scale + margin);
  const top = Math.round((workRect.top - hostRect.top) / scale + margin);
  const width = Math.max(200, Math.round(workRect.width / scale - margin * 2));
  const height = Math.max(80, Math.round(workRect.height / scale - margin * 2));
  return {
    top: `${top}px`,
    left: `${left}px`,
    right: 'auto',
    bottom: 'auto',
    width: `${width}px`,
    height: `${height}px`,
  };
}

/**
 * Frame mode for floating tool windows (not modals / not the main app).
 * Maximize fills the workspace host; minimize hides the window and adds a tray chip.
 * Stored panel geometry is left alone — only the displayed style is overridden.
 *
 * @param {object} [options]
 * @param {() => (HTMLElement | null | undefined)} [options.getHostEl]
 * @param {number} [options.margin]
 * @param {string} [options.trayId]
 * @param {string} [options.trayTitle]
 * @param {string} [options.trayKind]
 * @param {() => void} [options.onTrayClose]
 */
export function useFloatingWindowChrome(options = {}) {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const getHostEl = options.getHostEl;
  const trayId = options.trayId || null;
  const trayTitle = options.trayTitle || 'Window';
  const trayKind = options.trayKind || null;
  const onTrayClose = options.onTrayClose;

  const [frame, setFrame] = useState('normal');
  const [layoutTick, setLayoutTick] = useState(0);
  const preMinRef = useRef('normal');
  const closeRef = useRef(onTrayClose);
  useEffect(() => {
    closeRef.current = onTrayClose;
  }, [onTrayClose]);

  useEffect(() => {
    if (frame !== 'maximized' || typeof window === 'undefined') return undefined;
    const bumpLayout = () => setLayoutTick((n) => n + 1);
    window.addEventListener('resize', bumpLayout);
    const host = typeof getHostEl === 'function' ? getHostEl() : null;
    let observer = null;
    if (host && typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(bumpLayout);
      observer.observe(host);
      const workspace = host.classList?.contains?.('bb-app')
        ? host.querySelector?.('.bb-workspace')
        : null;
      if (workspace) observer.observe(workspace);
    }
    return () => {
      window.removeEventListener('resize', bumpLayout);
      observer?.disconnect();
    };
  }, [frame, getHostEl]);

  const isMinimized = frame === 'minimized';
  const isMaximized = frame === 'maximized';

  const restoreFromTray = useCallback(() => {
    setFrame(preMinRef.current === 'maximized' ? 'maximized' : 'normal');
  }, []);

  useEffect(() => {
    if (!trayId) return undefined;
    if (frame === 'minimized') {
      upsertMinimizedWindow({
        id: trayId,
        title: trayTitle,
        kind: trayKind,
        restore: restoreFromTray,
        close: () => {
          closeRef.current?.();
          removeMinimizedWindow(trayId);
        },
      });
    } else {
      removeMinimizedWindow(trayId);
    }
    return () => removeMinimizedWindow(trayId);
  }, [frame, trayId, trayTitle, trayKind, restoreFromTray]);

  const applyFrameStyle = useCallback((baseStyle) => {
    if (frame === 'minimized') {
      return {
        ...baseStyle,
        display: 'none',
      };
    }
    if (frame === 'maximized') {
      const host = typeof getHostEl === 'function' ? getHostEl() : null;
      void layoutTick;
      return maximizedFloatingStyle(host, margin);
    }
    return baseStyle;
  }, [frame, getHostEl, margin, layoutTick]);

  const onMinimize = useCallback(() => {
    setFrame((prev) => {
      if (prev === 'minimized') return preMinRef.current;
      preMinRef.current = prev === 'maximized' ? 'maximized' : 'normal';
      return 'minimized';
    });
  }, []);

  const onMaximize = useCallback(() => {
    setFrame((prev) => {
      if (prev === 'maximized') {
        preMinRef.current = 'normal';
        return 'normal';
      }
      preMinRef.current = 'maximized';
      return 'maximized';
    });
  }, []);

  const frameClassName = [
    isMinimized ? 'is-minimized' : '',
    isMaximized ? 'is-maximized' : '',
  ].filter(Boolean).join(' ');

  return {
    frame,
    isMinimized,
    isMaximized,
    frameClassName,
    applyFrameStyle,
    restore: restoreFromTray,
    /** Drag is OK while minimized; blocked while maximized. */
    allowMove: frame !== 'maximized',
    /** Corner resize only in the normal frame. */
    allowResize: frame === 'normal',
    onMinimize,
    onMaximize,
    chromeProps: {
      isMinimized,
      isMaximized,
      onMinimize,
      onMaximize,
    },
  };
}
