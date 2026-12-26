import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHAPE_LABELS } from '../../geometry/modularPiece/shapes.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { rowName } from './draftStore.js';
import { PREVIEW_YAW_STEP, previewYaw } from './thumbnailRenderer.js';

export const VIEWER_SIZE_PX = 384;

/** Larger copy of the row preview. Rotate and Reset match the row controls. */
export function PiecePreviewViewer({ row, renderer, onClose }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const facing = previewYaw(row.shape);
  const [locked, setLocked] = useState(true);
  const [yaw, setYaw] = useState(facing);

  useEffect(() => {
    renderer?.draw(canvasRef.current, row, { yaw, isometric: locked });
  }, [renderer, row, yaw, locked]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetPreview = () => {
    setYaw(previewYaw(row.shape));
    setLocked(true);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="bb-modpiece-viewer" role="presentation">
      <button
        type="button"
        className="bb-modpiece-viewer__backdrop"
        aria-label="Close piece preview"
        onClick={onClose}
      />
      <section
        className="bb-modpiece-viewer__card"
        role="dialog"
        aria-modal="true"
        aria-label={`${rowName(row)} preview`}
      >
        <header className="bb-modpiece-viewer__bar">
          <span className="bb-modpiece-viewer__title">{rowName(row)}</span>
          <span className="bb-modpiece-viewer__shape">{SHAPE_LABELS[row.shape]}</span>
          <WindowCloseButton onClick={onClose} title="Close piece preview" {...helpProps('modularPiece.previewClose')} />
        </header>
        <div className="bb-modpiece-viewer__stage">
          <canvas
            ref={canvasRef}
            className={`bb-modpiece-viewer__canvas${locked ? ' is-locked' : ''}`}
            width={VIEWER_SIZE_PX}
            height={VIEWER_SIZE_PX}
            aria-label={`${SHAPE_LABELS[row.shape]} preview`}
            {...helpProps('modularPiece.previewDrag')}
            onPointerDown={(event) => {
              if (locked || event.button !== 0) return;
              dragRef.current = { x: event.clientX, yaw };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              if (drag) setYaw(drag.yaw - (event.clientX - drag.x) * 0.02);
            }}
            onPointerUp={() => { dragRef.current = null; }}
            onPointerCancel={() => { dragRef.current = null; }}
          />
          <div className="bb-modpiece-viewer__actions">
            <button
              type="button"
              className={`bb-modpiece__lock${locked ? ' is-locked' : ''}`}
              aria-pressed={locked}
              aria-label={locked ? 'Unlock preview' : 'Lock preview to isometric'}
              {...helpProps('modularPiece.previewLock')}
              onClick={() => {
                setLocked((on) => {
                  if (!on) setYaw(previewYaw(row.shape));
                  return !on;
                });
              }}
            >
              {locked ? 'Locked' : 'Lock'}
            </button>
            <button
              type="button"
              className="bb-modpiece__lock"
              aria-label="Rotate preview"
              {...helpProps('modularPiece.previewRotate')}
              onClick={() => setYaw((current) => current + PREVIEW_YAW_STEP)}
            >
              Rotate
            </button>
            <button
              type="button"
              className="bb-modpiece__lock"
              aria-label="Reset preview"
              {...helpProps('modularPiece.previewReset')}
              onClick={resetPreview}
            >
              Reset
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
