import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { IconLock } from '../../ui/icons.jsx';
import { ResetViewIcon } from '../../ui/ResetViewIcon.jsx';

function IconUnlock() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M5.2 7V5.4A2.8 2.8 0 0 1 10.6 4.2l-1.2.7A1.5 1.5 0 0 0 6.5 5.6V7h4.9A1.2 1.2 0 0 1 12.6 8.2v4.6a1.2 1.2 0 0 1-1.2 1.2H4.6a1.2 1.2 0 0 1-1.2-1.2V8.2A1.2 1.2 0 0 1 4.6 7h.6Z"
      />
    </svg>
  );
}

function IconRotate() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <rect x="3.2" y="5.4" width="6.4" height="6.4" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M11.8 8.6c.8-1.8.2-3.8-1.6-4.6"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M12.4 5.2 11.7 8.8 8.6 7.2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Icon buttons for the row preview and the larger preview. */
export function PreviewActionButtons({
  locked,
  className = 'bb-modpiece__preview-actions',
  onToggleLock,
  onRotate,
  onReset,
}) {
  return (
    <div className={className}>
      <button
        type="button"
        className={`bb-btn bb-btn--icon bb-modpiece__lock${locked ? '' : ' bb-btn--active'}`}
        title={locked ? 'Unlock preview' : 'Lock preview to isometric'}
        aria-pressed={locked}
        aria-label={locked ? 'Unlock preview' : 'Lock preview to isometric'}
        {...helpProps('modularPiece.previewLock')}
        onClick={onToggleLock}
      >
        {locked ? <IconLock /> : <IconUnlock />}
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--icon bb-modpiece__lock"
        title="Rotate preview"
        aria-label="Rotate preview"
        {...helpProps('modularPiece.previewRotate')}
        onClick={onRotate}
      >
        <IconRotate />
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--icon bb-modpiece__lock"
        title="Reset preview"
        aria-label="Reset preview"
        {...helpProps('modularPiece.previewReset')}
        onClick={onReset}
      >
        <ResetViewIcon />
      </button>
    </div>
  );
}
