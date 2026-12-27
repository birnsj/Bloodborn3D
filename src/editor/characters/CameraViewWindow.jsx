import { useCallback, useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { readUiScale } from '../../ui/uiScale.js';
import { usePointerDrag } from '../../ui/pointerDrag.js';

const MIN_W = 220;
const MIN_H = 160;
const DEFAULT_W = 320;
const DEFAULT_H = 232;
const BAR_H = 32;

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
  const startDrag = usePointerDrag();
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

    const localPos = (clientX, clientY) => ({
      x: Math.max(8, Math.min(maxX, (clientX - hostRect.left - grabX) / scale)),
      y: Math.max(8, Math.min(maxY, (clientY - hostRect.top - grabY) / scale)),
    });

    // Snap left/top under the cursor immediately so the first move does not jump.
    setPos(localPos(event.clientX, event.clientY));

    startDrag({ onMove: (ev) => setPos(localPos(ev.clientX, ev.clientY)) });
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

    const startX = event.clientX;
    const startY = event.clientY;
    const maxW = Math.max(MIN_W, host.clientWidth - startPos.x - 8);
    const maxH = Math.max(MIN_H, host.clientHeight - startPos.y - 8);
    startDrag({
      onMove: (ev) => {
        const dx = (ev.clientX - startX) / scale;
        const dy = (ev.clientY - startY) / scale;
        setSize({
          w: Math.max(MIN_W, Math.min(maxW, Math.round(size.w + dx))),
          h: Math.max(MIN_H, Math.min(maxH, Math.round(size.h + dy))),
        });
      },
    });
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
