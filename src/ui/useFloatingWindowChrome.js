import { useCallback, useRef, useState } from 'react';

const DEFAULT_MARGIN = 8;
const DEFAULT_MINIMIZED_HEIGHT = 32;

/**
 * Frame mode for floating tool windows (not modals / not the main app).
 * Maximize fills the host; minimize collapses to the title bar in place.
 * Stored panel geometry is left alone — only the displayed style is overridden.
 *
 * @param {object} [options]
 * @param {() => (HTMLElement | null | undefined)} [options.getHostEl]
 * @param {number} [options.margin]
 * @param {number} [options.minimizedHeight]
 */
export function useFloatingWindowChrome(options = {}) {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const minimizedHeight = options.minimizedHeight ?? DEFAULT_MINIMIZED_HEIGHT;
  const getHostEl = options.getHostEl;

  const [frame, setFrame] = useState('normal');
  const preMinRef = useRef('normal');

  const isMinimized = frame === 'minimized';
  const isMaximized = frame === 'maximized';

  const applyFrameStyle = useCallback((baseStyle) => {
    if (frame === 'minimized') {
      return {
        ...baseStyle,
        height: `${minimizedHeight}px`,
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
  }, [frame, getHostEl, margin, minimizedHeight]);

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
