import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDraggableDialog } from '../../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { buildAiUsageRows, readAiUsageSources } from './aiUsageSnapshot.js';
import { connectAllAiProviders } from './connectAiProviders.js';

/**
 * Help → AI Usage… Remaining credits when status already has them; otherwise
 * the official usage / billing link. Portaled like Keyboard Shortcuts.
 */
export function AiUsageDialog({ open, onClose }) {
  const [rows, setRows] = useState(() => buildAiUsageRows());
  const [busy, setBusy] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    connectAllAiProviders()
      .catch(() => {})
      .then(() => {
        if (!cancelled) setRows(buildAiUsageRows(readAiUsageSources()));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, refreshKey]);

  const { dialogRef, headerDragProps } = useDraggableDialog(open);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="bb-dialog-root" role="presentation">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Close AI usage"
        onClick={() => onClose?.()}
      />
      <div
        ref={dialogRef}
        className="bb-dialog bb-dialog--ai-usage"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-ai-usage-title"
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <h2 id="bb-ai-usage-title" className="bb-dialog__title">AI Usage</h2>
          <WindowCloseButton onClick={() => onClose?.()} />
        </div>
        <div className="bb-dialog__body">
          <p className="bb-ai-usage__intro">
            Connection uses stored logins. Log in from each AI Assets provider when a row is not signed in.
            Numbers come from that provider’s status when this editor already has them; otherwise open the usage page.
          </p>
          <ul className="bb-ai-usage__list">
            {rows.map((row) => (
              <li key={row.id} className="bb-ai-usage__row">
                <div className="bb-ai-usage__head">
                  <span className="bb-ai-usage__name">{row.name}</span>
                  <span className={`bb-openart__pill${row.connected ? ' is-ok' : ' is-bad'}`}>
                    <span className="bb-openart__pill-dot" aria-hidden />
                    {row.status}
                  </span>
                </div>
                <div className="bb-ai-usage__usage">{row.usage}</div>
                <a
                  className="bb-ai-usage__link"
                  href={row.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {row.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="bb-dialog__footer">
          <button
            type="button"
            className="bb-btn"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setRefreshKey((n) => n + 1);
            }}
            {...helpProps('help.aiUsage.refresh')}
          >
            {busy ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            autoFocus
            onClick={() => onClose?.()}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
