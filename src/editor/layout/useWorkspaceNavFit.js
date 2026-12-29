import { useLayoutEffect, useState } from 'react';
import { measureWorkspaceNavFit, sameWorkspaceNavFit } from './workspaceNavFit.js';

/** Keep the workspace strip on one row as the window, scale, or active tab changes. */
export function useWorkspaceNavFit(navRef, revision) {
  const [fit, setFit] = useState({ icons: false, overflowIds: [] });

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;

    const apply = () => {
      const next = measureWorkspaceNavFit(nav);
      setFit((prev) => (sameWorkspaceNavFit(prev, next) ? prev : next));
    };

    apply();
    let alive = true;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(apply) : null;
    observer?.observe(nav);
    window.addEventListener('resize', apply);
    document.fonts?.ready?.then(() => { if (alive) apply(); });
    return () => {
      alive = false;
      observer?.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, [navRef, revision]);

  return fit;
}
