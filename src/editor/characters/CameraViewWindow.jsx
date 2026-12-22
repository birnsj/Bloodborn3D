import { useCallback, useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';

const MIN_W = 220;
const MIN_H = 160;
const DEFAULT_W = 320;
const DEFAULT_H = 232;
const BAR_H = 32;

/** .bb-app uses transform: scale(); client coords are scaled, CSS left/top are not. */
function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  const scaleRaw = app
    ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
    : 1;
  return Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
}

/**
 * Floating window that hosts the Controllers camera-view canvas.
 * Drag the title bar to move; drag the corner to resize. Close clears
 * the Camera display chip via onClose.
 */
export function CameraViewWindow({
  open = false,
  onClose = null,
  onCanvasReady = null,
}) {
  const canvasRef = useRef(null);
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const [pos, setPos] = useState(null);
  const [size, setSize] = useState({ w: DEFAULT_W, h: DEFAULT_H });
  const getHostEl = useCallback(
    () => panelRef.current?.offsetParent || panelRef.current?.parentElement,
    [],
  );
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'camera-view',
    trayTitle: 'Camera view',
    onTrayClose: () => onClose?.(),
  });

  useEffect(() => {
    if (!open) {
      onCanvasReady?.(null);
      return undefined;
    }
    const canvas = canvasRef.current;
    onCanvasReady?.(canvas || null);
    return () => onCanvasReady?.(null);
  }, [open, onCanvasReady]);

  // Place near the bottom-right of the preview host on first open.
  useEffect(() => {
    if (!open || pos) return undefined;
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!host) return undefined;
    setPos({
      x: Math.max(8, host.clientWidth - size.w - 24),
      y: Math.max(8, host.clientHeight - size.h - 24),
    });
    return undefined;
  }, [open, pos, size.w, size.h]);

  const onDragHandleDown = (event) => {
    if (event.button !== 0) return;
    if (!chrome.allowMove) return;
    if (event.target.closest('button')) return;
    event.preventDefault();
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!panel || !host) return;

    const scale = readUiScale(host);
    const hostRect = host.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const grabX = event.clientX - panelRect.left;
    const grabY = event.clientY - panelRect.top;
    const maxX = Math.max(8, host.clientWidth - panel.offsetWidth - 8);
    const maxY = Math.max(8, host.clientHeight - panel.offsetHeight - 8);
    dragRef.current = { grabX, grabY, hostRect, scale, maxX, maxY };

    const localPos = (clientX, clientY) => {
      const d = dragRef.current;
      if (!d) return { x: 8, y: 8 };
      const x = (clientX - d.hostRect.left - d.grabX) / d.scale;
      const y = (clientY - d.hostRect.top - d.grabY) / d.scale;
      return {
        x: Math.max(8, Math.min(d.maxX, x)),
        y: Math.max(8, Math.min(d.maxY, y)),
      };
    };

    // Snap left/top under the cursor immediately so the first move does not jump.
    setPos(localPos(event.clientX, event.clientY));

    const onMove = (ev) => {
      setPos(localPos(ev.clientX, ev.clientY));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeCornerDown = (event) => {
    if (event.button !== 0) return;
    if (!chrome.allowResize) return;
    event.preventDefault();
    event.stopPropagation();
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!panel || !host) return;

    const scale = readUiScale(host);
    const startPos = pos || {
      x: panel.offsetLeft,
      y: panel.offsetTop,
    };
    if (!pos) setPos(startPos);

    resizeRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startW: size.w,
      startH: size.h,
      startPosX: startPos.x,
      startPosY: startPos.y,
      scale,
      maxW: Math.max(MIN_W, host.clientWidth - startPos.x - 8),
      maxH: Math.max(MIN_H, host.clientHeight - startPos.y - 8),
    };

    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = (ev.clientX - r.startX) / r.scale;
      const dy = (ev.clientY - r.startY) / r.scale;
      setSize({
        w: Math.max(MIN_W, Math.min(r.maxW, Math.round(r.startW + dx))),
        h: Math.max(MIN_H, Math.min(r.maxH, Math.round(r.startH + dy))),
      });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!open) return null;

  const style = chrome.applyFrameStyle({
    left: pos ? `${pos.x}px` : undefined,
    top: pos ? `${pos.y}px` : undefined,
    right: pos ? 'auto' : '24px',
    bottom: pos ? 'auto' : '24px',
    width: `${size.w}px`,
    height: `${size.h}px`,
  });
  const displayH = Number.parseInt(String(style.height), 10) || size.h;
  const displayW = Number.parseInt(String(style.width), 10) || size.w;
  const canvasH = Math.max(80, displayH - BAR_H);

  return (
    <div
      ref={panelRef}
      className={`bb-camera-view-window${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}`}
      style={style}
      role="dialog"
      aria-label="Camera view"
    >
      <div
        className="bb-camera-view-window__bar"
        onPointerDown={onDragHandleDown}
      >
        <span className="bb-camera-view-window__title">Camera view</span>
        <WindowChromeButtons
          className="bb-camera-view-window__chrome"
          closeTitle="Close camera view"
          {...chrome.chromeProps}
          onClose={() => onClose?.()}
          {...helpProps('characters.cameraView')}
        />
      </div>
      <canvas
        ref={canvasRef}
        className="bb-camera-view-window__canvas"
        width={displayW}
        height={canvasH}
        style={{ height: `${canvasH}px` }}
      />
      {chrome.allowResize ? (
        <div
          className="bb-camera-view-window__resize bb-float-resize"
          role="separator"
          aria-orientation="both"
          aria-label="Resize camera view"
          title="Drag to resize"
          onPointerDown={onResizeCornerDown}
        />
      ) : null}
    </div>
  );
}
