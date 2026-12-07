import { useLayoutEffect, useRef, useState } from 'react';
import { cropReadout, regionFromDrag } from './cropGeometry.js';
import { snapPoint } from './gridSnap.js';

const MIN_DRAG = 0.01;
const clamp01 = (n) => Math.min(1, Math.max(0, n));

/**
 * Select Region: drag anywhere on the picture to draw a box (the same gesture as Select Region in
 * Project Art). Releasing hands the box to `onSelect`, which makes it the crop. Points are fractions
 * of this element's on-screen box, so it is right at any preview size and zoom. A locked shape
 * (`aspect`) and grid snapping (`snap`: `{ grid, W, H }` or null) apply while drawing.
 */
export function RegionSelectLayer({ aspect = null, imgAspect = 1, snap = null, size, onSelect }) {
  const rootRef = useRef(null);
  const drag = useRef(null);
  const [live, setLive] = useState(null);
  const latest = useRef({ aspect, imgAspect, snap, onSelect });
  useLayoutEffect(() => {
    latest.current = { aspect, imgAspect, snap, onSelect };
  });

  const pointOf = (e) => {
    const box = rootRef.current?.getBoundingClientRect();
    if (!box || !(box.width > 0) || !(box.height > 0)) return null;
    return { x: clamp01((e.clientX - box.left) / box.width), y: clamp01((e.clientY - box.top) / box.height) };
  };

  const boxFor = (start, end) => {
    const { aspect: a, imgAspect: ia, snap: s } = latest.current;
    return regionFromDrag(start, end, { aspect: a, imgAspect: ia, snap: s });
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const p = pointOf(e);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    const { snap: s } = latest.current;
    const start = s && s.grid > 0 ? snapPoint(p, s.grid, s.W, s.H) : p;
    drag.current = { start, raw: p };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* the drag still works without capture while the pointer stays over the picture */
    }
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    const p = d && pointOf(e);
    if (p) setLive(boxFor(d.start, p));
  };

  const finish = (e) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* the pointer was already released */
    }
    setLive(null);
    const p = pointOf(e);
    // A click without a drag is not a region.
    if (!p || Math.abs(p.x - d.raw.x) < MIN_DRAG || Math.abs(p.y - d.raw.y) < MIN_DRAG) return;
    latest.current.onSelect(boxFor(d.start, p));
  };

  const pct = (n) => `${n * 100}%`;
  return (
    <div
      ref={rootRef}
      className="bb-ie-region"
      data-testid="region-select-layer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      {live ? (
        <div
          className="bb-ie-region__box"
          style={{
            left: pct(live.x), top: pct(live.y), width: pct(live.w), height: pct(live.h),
          }}
        >
          <span className="bb-ie-readout" data-testid="region-readout">
            {cropReadout(live, size.width, size.height)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
