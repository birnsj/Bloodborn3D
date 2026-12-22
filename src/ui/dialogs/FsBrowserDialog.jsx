/**
 * In-editor file / folder picker: navigator, search, and New folder.
 * Disk listing comes from the localhost /api/fs-browser API.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WindowCloseButton } from '../WindowCloseButton.jsx';
import { useDraggableDialog } from './useDraggableDialog.js';
import {
  createFsBrowserFolder,
  listFsBrowserDir,
} from '../../io/fsBrowserClient.js';

function crumbsFor(dirPath) {
  if (!dirPath) return [{ label: 'This PC', path: '' }];
  const normalized = String(dirPath).replace(/\//g, '\\');
  const parts = normalized.split('\\').filter(Boolean);
  const crumbs = [{ label: 'This PC', path: '' }];
  let acc = '';
  parts.forEach((part, index) => {
    if (index === 0 && /^[A-Za-z]:$/.test(part)) acc = `${part}\\`;
    else acc = acc ? `${acc.replace(/\\$/, '')}\\${part}` : part;
    crumbs.push({ label: part, path: acc });
  });
  return crumbs;
}

function matchesExtension(name, extensions) {
  if (!extensions?.length) return true;
  const lower = String(name || '').toLowerCase();
  return extensions.some((ext) => lower.endsWith(String(ext).toLowerCase()));
}

/**
 * @param {{
 *   request: {
 *     mode?: 'folder'|'open'|'save',
 *     title?: string,
 *     initialDir?: string,
 *     fileName?: string,
 *     extensions?: string[],
 *     confirmLabel?: string,
 *   },
 *   onCancel: () => void,
 *   onConfirm: (path: string) => void,
 * }} props
 */
export function FsBrowserDialog({ request, onCancel, onConfirm }) {
  const mode = request.mode === 'open' || request.mode === 'save' ? request.mode : 'folder';
  const extensions = useMemo(
    () => request.extensions || (mode === 'folder' ? [] : ['.json']),
    [request.extensions, mode],
  );
  const [dirPath, setDirPath] = useState(String(request.initialDir || ''));
  const [pathDraft, setPathDraft] = useState(String(request.initialDir || ''));
  const [query, setQuery] = useState('');
  const [listing, setListing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState(String(request.fileName || ''));
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('New folder');
  const searchRef = useRef(null);
  const newFolderRef = useRef(null);
  const { dialogRef, headerDragProps } = useDraggableDialog(true);

  const load = async (nextPath, nextQuery = query) => {
    setBusy(true);
    setError('');
    try {
      const data = await listFsBrowserDir(nextPath, nextQuery);
      setListing(data);
      setDirPath(data.path || '');
      setPathDraft(data.path || '');
      setSelected(null);
    } catch (err) {
      setError(err.message || 'Could not open that folder');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load(String(request.initialDir || ''), '');
    const id = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
    // Load once when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  useEffect(() => {
    if (!listing) return undefined;
    const id = window.setTimeout(() => { void load(dirPath, query); }, 120);
    return () => window.clearTimeout(id);
    // Search filters the current folder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (!newFolderOpen) return undefined;
    const id = window.setTimeout(() => {
      newFolderRef.current?.focus();
      newFolderRef.current?.select();
    }, 0);
    return () => window.clearTimeout(id);
  }, [newFolderOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (newFolderOpen) {
        setNewFolderOpen(false);
        return;
      }
      onCancel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [newFolderOpen, onCancel]);

  const visibleEntries = useMemo(() => {
    const entries = listing?.entries || [];
    if (mode === 'folder') return entries.filter((entry) => entry.kind === 'dir');
    return entries.filter((entry) => entry.kind === 'dir' || matchesExtension(entry.name, extensions));
  }, [listing, mode, extensions]);

  const confirmPath = () => {
    if (mode === 'folder') {
      const chosen = selected?.kind === 'dir' ? selected.path : dirPath;
      if (!chosen) {
        setError('Choose a folder');
        return;
      }
      onConfirm(chosen);
      return;
    }
    if (mode === 'open') {
      if (!selected || selected.kind !== 'file') {
        setError('Choose a file');
        return;
      }
      onConfirm(selected.path);
      return;
    }
    const name = String(fileName || '').trim();
    if (!name) {
      setError('Enter a file name');
      return;
    }
    if (!dirPath) {
      setError('Open a folder before saving');
      return;
    }
    const withExt = matchesExtension(name, extensions) ? name : `${name}${extensions[0] || ''}`;
    const sep = dirPath.endsWith('\\') || dirPath.endsWith('/') ? '' : (dirPath.includes('\\') ? '\\' : '/');
    onConfirm(`${dirPath}${sep}${withExt}`);
  };

  const enterEntry = (entry) => {
    if (entry.kind === 'dir') {
      setQuery('');
      void load(entry.path, '');
      return;
    }
    setSelected(entry);
    if (mode === 'save') setFileName(entry.name);
  };

  const submitNewFolder = async () => {
    if (!dirPath) {
      setError('Open a folder before creating a new one');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await createFsBrowserFolder(dirPath, newFolderName);
      setNewFolderOpen(false);
      setQuery('');
      await load(created.path, '');
    } catch (err) {
      setError(err.message || 'Could not create the folder');
    } finally {
      setBusy(false);
    }
  };

  const crumbs = crumbsFor(dirPath);
  const confirmLabel = request.confirmLabel
    || (mode === 'folder' ? 'Select Folder' : mode === 'save' ? 'Save' : 'Open');

  const tree = (
    <div className="bb-dialog-root bb-fs-browser-root" role="presentation">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Dismiss file browser"
        onClick={onCancel}
      />
      <div
        ref={dialogRef}
        className="bb-dialog bb-dialog--fs-browser"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-fs-browser-title"
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <h2 id="bb-fs-browser-title" className="bb-dialog__title">{request.title || 'Choose a folder'}</h2>
          <WindowCloseButton onClick={onCancel} />
        </div>
        <div className="bb-dialog__body bb-fs-browser">
          <div className="bb-fs-browser__nav">
            <button
              type="button"
              className="bb-btn"
              disabled={!listing || listing.parent == null}
              onClick={() => { setQuery(''); void load(listing?.parent || '', ''); }}
            >
              Up
            </button>
            <button
              type="button"
              className="bb-btn"
              onClick={() => { setQuery(''); void load('', ''); }}
            >
              This PC
            </button>
            <div className="bb-fs-browser__crumbs" aria-label="Folder path">
              {crumbs.map((crumb) => (
                <button
                  key={crumb.path || 'roots'}
                  type="button"
                  className="bb-fs-browser__crumb"
                  onClick={() => { setQuery(''); void load(crumb.path, ''); }}
                >
                  {crumb.label}
                </button>
              ))}
            </div>
          </div>
          <div className="bb-fs-browser__tools">
            <input
              className="bb-input bb-dialog__input"
              type="text"
              spellCheck={false}
              aria-label="Current folder"
              value={pathDraft}
              placeholder="This PC"
              onChange={(e) => setPathDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setQuery('');
                  void load(pathDraft, '');
                }
              }}
            />
            <input
              ref={searchRef}
              className="bb-input bb-dialog__input"
              type="search"
              aria-label="Search this folder"
              placeholder="Search this folder"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              className="bb-btn"
              disabled={!dirPath || busy}
              onClick={() => {
                setNewFolderName('New folder');
                setNewFolderOpen(true);
              }}
            >
              New folder
            </button>
          </div>
          {newFolderOpen && (
            <div className="bb-fs-browser__new">
              <input
                ref={newFolderRef}
                className="bb-input bb-dialog__input"
                type="text"
                aria-label="New folder name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void submitNewFolder();
                  }
                }}
              />
              <button type="button" className="bb-btn bb-btn--primary" onClick={() => { void submitNewFolder(); }}>
                Create
              </button>
              <button type="button" className="bb-btn" onClick={() => setNewFolderOpen(false)}>
                Cancel
              </button>
            </div>
          )}
          {error && <p className="bb-fs-browser__error">{error}</p>}
          <div className="bb-fs-browser__list" role="listbox" aria-label="Folder contents">
            {visibleEntries.map((entry) => (
              <button
                key={entry.path}
                type="button"
                role="option"
                aria-selected={selected?.path === entry.path}
                className={`bb-fs-browser__row${selected?.path === entry.path ? ' is-selected' : ''}`}
                onClick={() => {
                  setSelected(entry);
                  if (mode === 'save' && entry.kind === 'file') setFileName(entry.name);
                }}
                onDoubleClick={() => enterEntry(entry)}
              >
                <span className="bb-fs-browser__kind">{entry.kind === 'dir' ? 'Folder' : 'File'}</span>
                <span className="bb-fs-browser__name">{entry.name}</span>
              </button>
            ))}
            {!busy && visibleEntries.length === 0 && (
              <p className="bb-muted bb-fs-browser__empty">
                {query ? 'No matching items in this folder.' : 'This folder is empty.'}
              </p>
            )}
          </div>
          {mode === 'save' && (
            <label className="bb-fs-browser__save">
              <span>File name</span>
              <input
                className="bb-input bb-dialog__input"
                type="text"
                aria-label="File name"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    confirmPath();
                  }
                }}
              />
            </label>
          )}
        </div>
        <div className="bb-dialog__footer">
          <button type="button" className="bb-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="bb-btn bb-btn--primary" onClick={confirmPath}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(tree, document.body) : null;
}
