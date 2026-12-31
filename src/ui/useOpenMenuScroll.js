import { useLayoutEffect } from 'react';
import { fitOpenMenu, scrollOpenMenuSelection } from './openMenuScroll.js';

/** Cap an open menu to the window, keep its wheel, and reveal the current choice. */
export function useOpenMenuScroll(open, menuRef, { revealSelection = false } = {}) {
  useLayoutEffect(() => {
    if (!open) return undefined;
    let menu = null;
    let frame = 0;
    const fit = () => {
      if (menu) fitOpenMenu(menu);
    };
    const onWheel = (event) => {
      event.stopPropagation();
    };
    const start = () => {
      menu = menuRef?.current || null;
      if (!menu) return;
      fit();
      if (revealSelection) scrollOpenMenuSelection(menu);
      frame = requestAnimationFrame(() => {
        fit();
        if (revealSelection) scrollOpenMenuSelection(menu);
      });
      menu.addEventListener('wheel', onWheel);
      window.addEventListener('resize', fit);
    };
    start();
    if (!menu) frame = requestAnimationFrame(start);
    return () => {
      cancelAnimationFrame(frame);
      menu?.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', fit);
    };
  }, [open, menuRef, revealSelection]);
}
