import { createPortal } from 'react-dom';
import { useDraggableDialog } from '../../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { packageGamePercent, packageGameStageLabel } from './packageGameProgress.js';

/**
 * Progress, error and result for Tools → Package Game.
 * @param {{
 *   open: boolean,
 *   state: 'running'|'ok'|'error'|null,
 *   stage?: string|null,
 *   message?: string,
 *   percent?: number|null,
 *   outDir?: string|null,
 *   onClose?: () => void,
 * }} props
 */
export function PackageGameDialog({
  open,
  state,
  stage = null,
  message = '',
  percent = null,
  outDir = null,
  onClose,
}) {
  const { dialogRef, headerDragProps } = useDraggableDialog(open);
  if (!open) return null;

  const running = state === 'running';
  const title = state === 'ok' ? 'Package Game' : state === 'error' ? 'Package Game failed' : 'Packaging game';
  const barPercent = Number.isFinite(percent) ? percent : packageGamePercent(stage, state);
  const stageLabel = packageGameStageLabel(stage, state);
  const detail = running && message && message !== stageLabel ? message : '';
  const showBar = running || state === 'ok' || (state === 'error' && Number.isFinite(barPercent));

  return createPortal(
    <div className="bb-dialog-backdrop" role="presentation">
      <div
        className="bb-dialog bb-dialog--settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-package-game-title"
        ref={dialogRef}
      >
        <div className="bb-dialog__header" {...headerDragProps}>
          <h2 id="bb-package-game-title" className="bb-dialog__title">{title}</h2>
          {running ? null : <WindowCloseButton onClick={() => onClose?.()} />}
        </div>
        <div className="bb-dialog__body">
          {showBar ? (
            <div
              className="bb-package-game__track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={barPercent}
              aria-label="Package Game progress"
            >
              <div className="bb-package-game__fill" style={{ width: `${barPercent}%` }} />
            </div>
          ) : null}
          <p className={state === 'error' ? 'bb-settings__error' : 'bb-settings__intro'} role={state === 'error' ? 'alert' : 'status'}>
            {state === 'error' ? message : (stageLabel || message)}
          </p>
          {detail ? (
            <p className="bb-package-game__detail" role="status">{detail}</p>
          ) : null}
          {state === 'ok' && outDir ? (
            <p className="bb-settings__ok" role="status">
              Output folder: {outDir}
            </p>
          ) : null}
        </div>
        <div className="bb-dialog__footer">
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={running}
            onClick={() => onClose?.()}
            {...helpProps('packageGame.close', running ? 'Packaging is still running.' : null)}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
