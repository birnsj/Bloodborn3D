import { useMemo } from 'react';
import {
  openArtConnect,
  openArtLogin,
} from '../openArtUiStore.js';

export function OpenArtStatusRow({
  ui,
  notify,
}) {
  const statusLabel = useMemo(() => {
    if (ui.errorCode === 'CLI_MISSING') return 'CLI missing';
    if (ui.errorCode === 'AUTH_FAILED') return 'Not authenticated';
    if (ui.phase === 'connecting') return 'Connecting…';
    if (ui.status?.ok) return 'Connected';
    if (ui.phase === 'failed' && ui.error) return 'Error';
    return 'Unknown';
  }, [ui]);

  return (
    <>
      <div className="bb-openart__status-row">
        <span className={`bb-openart__pill${ui.status?.ok ? ' is-ok' : ' is-bad'}`}>
          <span className="bb-openart__pill-dot" aria-hidden />
          {statusLabel}
        </span>
        <span className="bb-muted">
          {ui.lastCredits != null
            ? `${Number(ui.lastCredits).toLocaleString()} credits`
            : '— credits'}
        </span>
        {(ui.errorCode === 'AUTH_FAILED' || (!ui.status?.ok && ui.errorCode !== 'CLI_MISSING')) && (
          <button
            type="button"
            className="bb-btn"
            disabled={ui.busy || ui.errorCode === 'CLI_MISSING'}
            onClick={() => {
              openArtLogin()
                .then((res) => notify(res.message || 'Finish browser login, then Refresh.'))
                .catch((err) => notify(err.message));
            }}
          >
            Log in
          </button>
        )}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={ui.busy}
          onClick={() => openArtConnect().catch((err) => notify(err.message))}
        >
          Refresh
        </button>
      </div>

      {ui.error && (
        <div className="bb-openart__error" role="alert">
          {ui.errorCode ? `[${ui.errorCode}] ` : ''}{ui.error}
        </div>
      )}
    </>
  );
}
