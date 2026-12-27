/** Lock, rotate, drag and reset shared by the row preview and the larger viewer. */

import { useRef, useState } from 'react';
import { PREVIEW_YAW_STEP, previewYaw } from './thumbnailRenderer.js';

const DRAG_RADIANS_PER_PX = 0.02;

export function usePreviewOrbit(shape) {
  const dragRef = useRef(null);
  const [locked, setLocked] = useState(true);
  const [yaw, setYaw] = useState(() => previewYaw(shape));
  const [seenShape, setSeenShape] = useState(shape);

  const reset = () => {
    setYaw(previewYaw(shape));
    setLocked(true);
  };

  // A new shape faces the camera its own way, so the old angle no longer applies.
  if (seenShape !== shape) {
    setSeenShape(shape);
    reset();
  }

  const endDrag = () => { dragRef.current = null; };

  return {
    locked,
    yaw,
    reset,
    rotate: () => setYaw((current) => current + PREVIEW_YAW_STEP),
    toggleLock: () => {
      if (locked) setLocked(false);
      else reset();
    },
    dragHandlers: {
      onPointerDown: (event) => {
        if (locked || event.button !== 0) return;
        dragRef.current = { x: event.clientX, yaw };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event) => {
        const drag = dragRef.current;
        if (drag) setYaw(drag.yaw - (event.clientX - drag.x) * DRAG_RADIANS_PER_PX);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
