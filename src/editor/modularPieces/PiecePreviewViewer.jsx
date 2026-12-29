import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SHAPE_LABELS } from '../../geometry/modularPiece/shapes.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { rowName } from './draftStore.js';
import { PreviewActionButtons } from './PreviewActionButtons.jsx';
import { usePreviewOrbit } from './usePreviewOrbit.js';

export const VIEWER_SIZE_PX = 384;

/** Larger copy of the row preview. Rotate and Reset match the row controls. */
export function PiecePreviewViewer({ row, renderer, onClose, mapsEpoch = 0 }) {
  const canvasRef = useRef(null);
  const rootRef = useRef(null);
  const { locked, yaw, reset, rotate, toggleLock, dragHandlers } = usePreviewOrbit(row.shape);

  useEffect(() => {
    renderer?.draw(canvasRef.current, row, { yaw, isometric: locked });
  }, [renderer, row, yaw, locked, mapsEpoch]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  // Keys from inside the preview stop at the editor window, so Escape is also handled here.
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div ref={rootRef} className="bb-modpiece-viewer" role="presentation" tabIndex={-1} onKeyDown={onKeyDown}>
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
        <header className="bb-dialog__header bb-dialog__header--window bb-modpiece-viewer__bar">
          <span className="bb-dialog__title bb-modpiece-viewer__title">{rowName(row)}</span>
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
            {...dragHandlers}
          />
          <PreviewActionButtons
            locked={locked}
            className="bb-modpiece-viewer__actions"
            onToggleLock={toggleLock}
            onRotate={rotate}
            onReset={reset}
          />
        </div>
      </section>
    </div>,
    document.body,
  );
}
