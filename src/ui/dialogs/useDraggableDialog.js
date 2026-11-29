import { useCallback, useEffect, useRef } from 'react';

const EDGE_MARGIN = 8;

/**
 * Keep a fixed-position dialog rectangle inside the viewport.
 * @param {{ left: number, top: number, width: number, height: number }} box
 * @param {{ width: number, height: number }} [viewport]
 */
export function clampDialogPosition(box, viewport = {
  width: typeof window !== 'undefined' ? window.innerWidth : 800,
  height: typeof window !== 'undefined' ? window.innerHeight : 600,
}) {
  const width = Math.max(0, Number(box.width) || 0);
  const height = Math.max(0, Number(box.height) || 0);
  const maxLeft = Math.max(EDGE_MARGIN, viewport.width - width - EDGE_MARGIN);
  const maxTop = Math.max(EDGE_MARGIN, viewport.height - height - EDGE_MARGIN);
  return {
    left: Math.min(maxLeft, Math.max(EDGE_MARGIN, Math.round(box.left))),
    top: Math.min(maxTop, Math.max(EDGE_MARGIN, Math.round(box.top))),
  };
}

function clearDialogPosition(el) {
  if (!el) return;
  el.style.position = '';
  el.style.left = '';
  el.style.top = '';
  el.style.right = '';
  el.style.bottom = '';
  el.style.margin = '';
  el.style.transform = '';
}

/**
 * Drag a portaled `.bb-dialog` by its header (pointer capture, viewport-clamped).
 * Attach `dialogRef` to the dialog card and spread `headerDragProps` on `.bb-dialog__header`.
 *
 * @param {boolean} [active=true] when false, clears any leftover fixed position
 */
export function useDraggableDialog(active = true) {
  const dialogRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (active) return undefined;
    clearDialogPosition(dialogRef.current);
    dragRef.current = null;
    return undefined;
  }, [active]);

  const onHeaderPointerDown = useCallback((e) => {
    if (e.button !== 0) return;
    if (e.target.closest('button, input, select, textarea, a, label')) return;
    const el = dialogRef.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    el.style.right = 'auto';
    el.style.margin = '0';
    el.style.transform = 'none';
    dragRef.current = {
      pointerId: e.pointerId,
      grabX: e.clientX - rect.left,
      grabY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    e.currentTarget.classList.add('is-dragging');
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const onHeaderPointerMove = useCallback((e) => {
    const drag = dragRef.current;
    const el = dialogRef.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    const next = clampDialogPosition({
      left: e.clientX - drag.grabX,
      top: e.clientY - drag.grabY,
      width: drag.width,
      height: drag.height,
    });
    el.style.left = `${next.left}px`;
    el.style.top = `${next.top}px`;
  }, []);

  const endDrag = useCallback((e) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e?.pointerId != null && drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    e?.currentTarget?.classList?.remove('is-dragging');
    try {
      if (e?.pointerId != null) e.currentTarget?.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  return {
    dialogRef,
    headerDragProps: {
      onPointerDown: onHeaderPointerDown,
      onPointerMove: onHeaderPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onLostPointerCapture: () => {
        dragRef.current = null;
      },
    },
  };
}
