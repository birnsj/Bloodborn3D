import { useCallback, useLayoutEffect, useRef } from 'react';
import { CROP_CORNERS, cropReadout, moveCrop, resizeCrop } from './cropGeometry.js';
import { snapMoveRect, snapResizedRect } from './gridSnap.js';

/**
 * Draggable crop box laid over the preview. All maths is in fractions of the picture (see
 * cropGeometry.js), measured against this element's own on-screen box, so it stays correct at any
 * preview size and at any zoom. `snap` is `{ grid, W, H }` (picture pixels) or null for no snapping.
 */
export function CropOverlay({
  rect, aspect, imgAspect, snap = null, size, onChange, onGestureStart = null, onGestureEnd = null,
}) {
  const rootRef = useRef(null);
  const drag = useRef(null);
  const latest = useRef({ rect, aspect, imgAspect, snap, onChange, onGestureStart, onGestureEnd });
  // Synced in a layout effect so a pointer event right after a render never sees stale props.
  useLayoutEffect(() => {
    latest.current = { rect, aspect, imgAspect, snap, onChange, onGestureStart, onGestureEnd };
  });

  const onMove = useCallback((e) => {
    const d = drag.current;
    const box = rootRef.current?.getBoundingClientRect();
    if (!d || !box || !(box.width > 0) || !(box.height > 0)) return;
    const dx = (e.clientX - d.startX) / box.width;
    const dy = (e.clientY - d.startY) / box.height;
    const { aspect: a, imgAspect: ia, snap: s, onChange: change } = latest.current;
    const next = d.corner
      ? resizeCrop(d.rect, d.corner, dx, dy, { aspect: a, imgAspect: ia })
      : moveCrop(d.rect, dx, dy);
    if (!s || !(s.grid > 0)) {
      change(next);
      return;
    }
    // Snapping is applied to the raw drag from where it started, so it never drifts.
    change(d.corner
      ? snapResizedRect(next, d.corner, s.grid, s.W, s.H, { aspect: a })
      : snapMoveRect(next, s.grid, s.W, s.H));
  }, []);

  // Named so the handler can unregister itself without capturing its own declaration.
  const stop = useCallback(function stopDrag() {
    if (drag.current) latest.current.onGestureEnd?.();
    drag.current = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', stopDrag);
    window.removeEventListener('pointercancel', stopDrag);
  }, [onMove]);

  const begin = (e, corner) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    latest.current.onGestureStart?.();
    drag.current = {
      corner, startX: e.clientX, startY: e.clientY, rect: latest.current.rect,
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  useLayoutEffect(() => stop, [stop]);

  const pct = (n) => `${n * 100}%`;
  return (
    <div ref={rootRef} className="bb-ie-crop" data-testid="crop-overlay">
      <div
        className="bb-ie-crop__box"
        style={{
          left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h),
        }}
        onPointerDown={(e) => begin(e, null)}
      >
        <span className="bb-ie-readout" data-testid="crop-readout">
          {cropReadout(rect, size.width, size.height)}
        </span>
        {CROP_CORNERS.map((corner) => (
          <span
            key={corner}
            className={`bb-ie-crop__handle bb-ie-crop__handle--${corner}`}
            onPointerDown={(e) => begin(e, corner)}
          />
        ))}
      </div>
    </div>
  );
}
