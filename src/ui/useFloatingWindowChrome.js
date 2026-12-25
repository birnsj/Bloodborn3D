import { useCallback, useEffect, useRef, useState } from 'react';
import {
  removeMinimizedWindow,
  upsertMinimizedWindow,
} from './minimizedWindowTrayStore.js';

const DEFAULT_MARGIN = 8;

/**
 * Frame mode for floating tool windows (not modals / not the main app).
 * Maximize fills the host; minimize hides the window and adds a tray chip.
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
  const preMinRef = useRef('normal');
  const closeRef = useRef(onTrayClose);
  useEffect(() => {
    closeRef.current = onTrayClose;
  }, [onTrayClose]);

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
    return baseStyle;
  }, [frame, getHostEl, margin]);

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
