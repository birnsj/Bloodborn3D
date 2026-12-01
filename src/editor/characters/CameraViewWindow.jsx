import { useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * Floating window that hosts the Controllers camera-view canvas.
 * Drag the title bar; close clears the Measuring Rig bar checkbox via onClose.
 */
export function CameraViewWindow({
  open = false,
  onClose = null,
  onCanvasReady = null,
}) {
  const canvasRef = useRef(null);
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const [offset, setOffset] = useState({ x: 24, y: 24 });

  useEffect(() => {
    if (!open) {
      onCanvasReady?.(null);
      return undefined;
    }
    const canvas = canvasRef.current;
    onCanvasReady?.(canvas || null);
    return () => onCanvasReady?.(null);
  }, [open, onCanvasReady]);

  useEffect(() => {
    if (!open) return undefined;
    const onMove = (event) => {
      const drag = dragRef.current;
      if (!drag) return;
      setOffset({
        x: Math.max(8, drag.startX + (event.clientX - drag.originX)),
        y: Math.max(8, drag.startY + (event.clientY - drag.originY)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="bb-camera-view-window"
      style={{ right: offset.x, bottom: offset.y }}
      role="dialog"
      aria-label="Camera view"
    >
      <div
        className="bb-camera-view-window__bar"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          if (event.target.closest('button')) return;
          dragRef.current = {
            originX: event.clientX,
            originY: event.clientY,
            startX: offset.x,
            startY: offset.y,
          };
        }}
      >
        <span className="bb-camera-view-window__title">Camera view</span>
        <button
          type="button"
          className="bb-btn bb-btn--ghost bb-camera-view-window__close"
          aria-label="Close camera view"
          {...helpProps('characters.cameraView')}
          onClick={() => onClose?.()}
        >
          ×
        </button>
      </div>
      <canvas
        ref={canvasRef}
        className="bb-camera-view-window__canvas"
        width={320}
        height={200}
      />
    </div>
  );
}
