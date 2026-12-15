import { helpProps, tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import { buildExternalLibrariesHeaderMenuItems } from '../projectArtMenus.js';
import {
  openExternalLibrary,
  googleDriveConnect,
  googleDriveDisconnect,
  googleDriveRefreshLibrary,
  googleDriveRemoveLibrary,
  refreshExternalLibraries,
} from '../projectArtStore.js';

const SETUP_STEPS = [
  '1. Google Cloud Console → enable Google Drive API.',
  '2. Credentials → Create OAuth client (Desktop app).',
  '3. Copy client id + secret into .google-drive-oauth.json in the project root (see .google-drive-oauth.json.example).',
  '4. Restart Vite (npm run dev), then click Log in again.',
].join('\n');

async function runGoogleLogin({ setStatus, notify }) {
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
}

export function ProjectArtNavExternalLibraries({
  store,
  openFromEvent,
  addExternalLibrary,
  setStatus,
  notify,
  alert,
}) {
  const authenticated = Boolean(store.externalAuth?.authenticated);
  const configured = Boolean(store.externalAuth?.configured);
  const setupHint = store.externalAuth?.setupHint
    || 'Create a Desktop OAuth client, enable Drive API, save clientId/clientSecret to .google-drive-oauth.json';

  const onLogIn = async () => {
    if (!configured) {
      const message = `${setupHint}\n\n${SETUP_STEPS}`;
      if (typeof alert === 'function') {
        await alert(message, { title: 'Google Log in — setup needed', tone: 'warning' });
      } else {
        notify(setupHint);
      }
      setStatus('Google: OAuth not configured');
      return;
    }
    try {
      await runGoogleLogin({ setStatus, notify });
    } catch (err) {
      notify(err.message || String(err));
      setStatus('Google sign-in failed');
    }
  };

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
            authenticated,
            configured,
            run: (action) => {
              if (action === 'add') addExternalLibrary();
              if (action === 'refresh') {
                refreshExternalLibraries()
                  .then(() => setStatus('Refreshed external libraries'))
                  .catch((err) => notify(err.message));
              }
              if (action === 'connect') {
                onLogIn().catch((err) => {
                  notify(err.message || String(err));
                  setStatus('Google sign-in failed');
                });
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
        <div className="bb-project-art__ext-auth-actions">
          {!authenticated && (
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              disabled={store.busy}
              title={configured
                ? 'Sign in with Google for private Drive folders (read-only)'
                : setupHint}
              aria-label="Log in with Google"
              onClick={() => { onLogIn().catch(() => {}); }}
              {...helpProps('projectArt.googleLogin')}
            >
              Log in
            </button>
          )}
          {authenticated && (
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              onClick={() => {
                googleDriveDisconnect()
                  .then(() => setStatus('Google account disconnected'))
                  .catch((err) => notify(err.message));
              }}
              {...helpProps('projectArt.googleLogout')}
            >
              Log out
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => addExternalLibrary()}
          >
            Add
          </button>
        </div>
      </div>
      <div className="bb-project-art__ext-auth bb-muted">
        {authenticated
          ? 'Google: connected (read-only)'
          : configured
            ? 'Google: not signed in'
            : 'Google: OAuth not configured'}
        {!configured && (
          <span title={setupHint}>{setupHint}</span>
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
