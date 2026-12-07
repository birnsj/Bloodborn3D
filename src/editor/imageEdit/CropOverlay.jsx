import { useCallback, useLayoutEffect, useRef } from 'react';
import { CROP_CORNERS, moveCrop, resizeCrop } from './cropGeometry.js';

/**
 * Draggable crop box laid over the preview. All maths is in fractions of the picture (see
 * cropGeometry.js), measured against this element's own on-screen box, so it stays correct at any
 * preview size.
 */
export function CropOverlay({ rect, aspect, imgAspect, onChange }) {
  const rootRef = useRef(null);
  const drag = useRef(null);
  const latest = useRef({ rect, aspect, imgAspect, onChange });
  // Synced in a layout effect so a pointer event right after a render never sees stale props.
  useLayoutEffect(() => {
    latest.current = { rect, aspect, imgAspect, onChange };
  });

  const onMove = useCallback((e) => {
    const d = drag.current;
    const box = rootRef.current?.getBoundingClientRect();
    if (!d || !box || !(box.width > 0) || !(box.height > 0)) return;
    const dx = (e.clientX - d.startX) / box.width;
    const dy = (e.clientY - d.startY) / box.height;
    const { aspect: a, imgAspect: ia, onChange: change } = latest.current;
    change(d.corner
      ? resizeCrop(d.rect, d.corner, dx, dy, { aspect: a, imgAspect: ia })
      : moveCrop(d.rect, dx, dy));
  }, []);

  // Named so the handler can unregister itself without capturing its own declaration.
  const stop = useCallback(function stopDrag() {
    drag.current = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', stopDrag);
    window.removeEventListener('pointercancel', stopDrag);
  }, [onMove]);

  const begin = (e, corner) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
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
