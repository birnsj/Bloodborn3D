import { useEffect, useMemo, useState } from 'react';
import {
  AI_ASSETS_SEGMENT,
  aiAssetsQuickFolder,
  foldersUnder,
  joinFolder,
  packageDestinations,
  sanitizePackageName,
} from './aiAssetDestination.js';
import { registerAiAssetDestinationOpener } from './aiAssetDestinationPrompt.js';
import { fetchAssetRegistry } from '../../io/assetFileApi.js';

function folderLabel(folder, kindRoot) {
  if (!folder) return '(root)';
  if (kindRoot && folder === kindRoot) return kindRoot;
  return folder;
}

/**
 * Mount once in the AI Assets workspace. Import / Save buttons call `pickAiAssetDestination`.
 */
export function AiAssetDestinationHost() {
  const [request, setRequest] = useState(null);

  useEffect(() => registerAiAssetDestinationOpener((next) => new Promise((resolve) => {
    setRequest({ ...next, resolve });
  })), []);

  if (!request) return null;

  return (
    <AiAssetDestinationDialog
      request={request}
      onClose={(result) => {
        request.resolve(result);
        setRequest(null);
      }}
    />
  );
}

function AiAssetDestinationDialog({ request, onClose }) {
  const kindRoot = request.kindRoot || '';
  const quickFolder = kindRoot ? aiAssetsQuickFolder(kindRoot) : AI_ASSETS_SEGMENT;
  const [known, setKnown] = useState(() => foldersUnder(request.folders || [], kindRoot));
  const [selected, setSelected] = useState(quickFolder);
  const [packageName, setPackageName] = useState(sanitizePackageName(request.packageName));
  const [newName, setNewName] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (request.folders) return undefined;
    fetchAssetRegistry()
      .then((data) => {
        if (cancelled) return;
        setKnown(foldersUnder(data?.folders || [], kindRoot));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kindRoot, request.folders]);

  const destinations = useMemo(() => packageDestinations({
    kindRoot,
    chosenFolder: selected,
    packageName,
    hasCompanions: Boolean(request.hasCompanions),
  }), [kindRoot, packageName, request.hasCompanions, selected]);

  const addFolder = () => {
    const name = sanitizePackageName(newName);
    if (!name || name === 'Asset') return;
    const next = joinFolder(selected || kindRoot, name);
    setKnown((list) => foldersUnder([...list, next], kindRoot));
    setSelected(next);
    setNewName('');
  };

  return (
    <div className="bb-ai-dest" role="presentation">
      <div className="bb-ai-dest__card" role="dialog" aria-modal="true" aria-label={request.title || 'Choose folder'}>
        <header className="bb-ai-dest__head">
          <h2>{request.title || 'Choose folder'}</h2>
          <button type="button" className="bb-btn" onClick={() => onClose(null)}>Cancel</button>
        </header>
        <p className="bb-muted">
          Pick a folder, make a new one, or send this result to the AI Assets folder.
          {request.hasCompanions ? ' The mesh and its textures share one package name.' : ''}
        </p>
        <label className="bb-field">
          <span>Package name</span>
          <input value={packageName} onChange={(event) => setPackageName(event.target.value)} />
        </label>
        <div className="bb-ai-dest__actions">
          <button type="button" className="bb-btn bb-btn--primary" onClick={() => setSelected(quickFolder)}>
            AI Assets folder
          </button>
        </div>
        <ul className="bb-ai-dest__list">
          {known.map((folder) => (
            <li key={folder || '(root)'}>
              <button
                type="button"
                className={`bb-ai-dest__folder${selected === folder ? ' is-active' : ''}`}
                onClick={() => setSelected(folder)}
              >
                {folderLabel(folder, kindRoot)}
              </button>
            </li>
          ))}
        </ul>
        <div className="bb-ai-dest__new">
          <input
            value={newName}
            placeholder="New folder name"
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') addFolder();
            }}
          />
          <button type="button" className="bb-btn" onClick={addFolder}>New folder</button>
        </div>
        <p className="bb-muted bb-ai-dest__preview">
          Saves to {destinations.primaryFolder || '(root)'}
          {request.hasCompanions ? ` · textures ${destinations.textureFolder}` : ''}
        </p>
        <footer className="bb-ai-dest__foot">
          <button type="button" className="bb-btn bb-btn--primary" onClick={() => onClose(destinations)}>
            Import here
          </button>
        </footer>
      </div>
    </div>
  );
}
