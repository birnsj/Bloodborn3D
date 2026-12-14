import { tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import { buildExternalLibrariesHeaderMenuItems } from '../projectArtMenus.js';
import {
  openExternalLibrary,
  googleDriveConnect,
  googleDriveDisconnect,
  googleDriveRefreshLibrary,
  googleDriveRemoveLibrary,
  refreshExternalLibraries,
} from '../projectArtStore.js';

export function ProjectArtNavExternalLibraries({
  store,
  openFromEvent,
  addExternalLibrary,
  setStatus,
  notify,
}) {
  return (
    <div
      className="bb-project-art__nav-section"
      {...tutorialProps('projectArt.nav.externalLibraries')}
    >
      <div
        className="bb-project-art__collections-head"
        onContextMenu={(event) => {
          if (event.target.closest('button')) return;
          openFromEvent(event, buildExternalLibrariesHeaderMenuItems({
            authenticated: Boolean(store.externalAuth?.authenticated),
            configured: Boolean(store.externalAuth?.configured),
            run: (action) => {
              if (action === 'add') addExternalLibrary();
              if (action === 'refresh') {
                refreshExternalLibraries()
                  .then(() => setStatus('Refreshed external libraries'))
                  .catch((err) => notify(err.message));
              }
              if (action === 'connect') {
                notify('A browser window should open for Google. Finish sign-in there, then return here.');
                googleDriveConnect()
                  .then((res) => {
                    notify(res?.message || 'Google Drive connected.');
                    return refreshExternalLibraries();
                  })
                  .catch((err) => notify(err.message));
              }
              if (action === 'disconnect') {
                googleDriveDisconnect()
                  .then(() => setStatus('Google account disconnected'))
                  .catch((err) => notify(err.message));
              }
            },
          }));
        }}
      >
        <span className="bb-project-art__nav-section-title">External Libraries</span>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          onClick={() => addExternalLibrary()}
        >
          Add
        </button>
      </div>
      <div className="bb-project-art__ext-auth bb-muted">
        {store.externalAuth?.authenticated
          ? 'Google: connected (read-only)'
          : store.externalAuth?.configured
            ? 'Google: not signed in'
            : 'Google: OAuth not configured'}
        {!store.externalAuth?.authenticated && store.externalAuth?.configured && (
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={store.busy}
            onClick={async () => {
              try {
                setStatus('Checking Google Drive sign-in…');
                // Tokens may already exist from a prior sign-in; sync UI before opening OAuth.
                const status = await refreshExternalLibraries();
                if (status?.authenticated) {
                  notify('Google account is already connected');
                  setStatus('Google: connected (read-only)');
                  return;
                }
                setStatus('Opening Google sign-in…');
                notify('Opening Google sign-in… Finish in the browser tab, then return here.');
                const res = await googleDriveConnect();
                if (res?.alreadyAuthenticated) {
                  notify('Google account is already connected');
                  setStatus('Google: connected (read-only)');
                } else {
                  notify(res.message || 'Google Drive connected.');
                  setStatus('Google: connected (read-only)');
                  await refreshExternalLibraries().catch(() => {});
                }
              } catch (err) {
                notify(err.message || String(err));
                setStatus('Google sign-in failed');
              }
            }}
          >
            Connect Google Account
          </button>
        )}
        {store.externalAuth?.authenticated && (
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => {
              googleDriveDisconnect()
                .then(() => setStatus('Google account disconnected'))
                .catch((err) => notify(err.message));
            }}
          >
            Disconnect
          </button>
        )}
        {!store.externalAuth?.configured && (
          <span title={store.externalAuth?.setupHint || ''}>
            {store.externalAuth?.setupHint
              || 'Create a Desktop OAuth client, enable Drive API, save .google-drive-oauth.json'}
          </span>
        )}
      </div>
      <ul className="bb-project-art__collection-list">
        {(store.externalLibraries || []).map((lib) => {
          const active = store.librarySource === 'gdrive'
            && store.activeExternalLibraryId === lib.id;
          return (
            <li key={lib.id}>
              <button
                type="button"
                className={`bb-project-art__collection${active ? ' is-active' : ''}`}
                onClick={async () => {
                  try {
                    if (!store.externalAuth?.authenticated) {
                      await refreshExternalLibraries();
                    }
                    await openExternalLibrary(lib.id, '');
                  } catch (err) {
                    notify(err.message);
                  }
                }}
                onContextMenu={(event) => {
                  openFromEvent(event, [
                    {
                      id: 'open',
                      label: 'Open Library',
                      onSelect: () => openExternalLibrary(lib.id, '')
                        .catch((err) => notify(err.message)),
                    },
                    {
                      id: 'refresh',
                      label: 'Refresh Folder',
                      onSelect: () => googleDriveRefreshLibrary(lib.id)
                        .then(() => setStatus(`Refreshed “${lib.name}”`))
                        .catch((err) => notify(err.message)),
                    },
                    {
                      id: 'browser',
                      label: 'Open in Google Drive',
                      onSelect: () => {
                        const href = lib.webViewLink || lib.sourceUrl;
                        if (href) window.open(href, '_blank', 'noopener,noreferrer');
                      },
                    },
                    { id: 'sep', separator: true },
                    {
                      id: 'remove',
                      label: 'Remove Library',
                      danger: true,
                      onSelect: () => googleDriveRemoveLibrary(lib.id)
                        .then(() => setStatus(`Removed “${lib.name}”`))
                        .catch((err) => notify(err.message)),
                    },
                  ]);
                }}
                title={lib.sourceUrl || lib.folderId}
              >
                {lib.name || 'Google Drive'}
              </button>
            </li>
          );
        })}
        {!(store.externalLibraries || []).length && (
          <li className="bb-muted" style={{ padding: '4px 8px', fontSize: 12 }}>
            Add a Google Drive folder URL to browse shared concept art.
          </li>
        )}
      </ul>
    </div>
  );
}
