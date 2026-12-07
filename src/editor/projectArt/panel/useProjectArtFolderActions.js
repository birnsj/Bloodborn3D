// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useCallback } from 'react';
import {
  openExternalLibrary,
  openFolder,
  projectArtCopy,
  projectArtDelete,
  projectArtMkdir,
  projectArtMove,
  projectArtOpenInExplorer,
  projectArtRename,
  setExpandedPath,
  googleDriveRefreshLibrary,
} from '../projectArtStore.js';

export function useProjectArtFolderActions({
  store,
  fileRef,
  confirm,
  prompt,
  notify,
  setStatus,
}) {
  const runFolderAction = useCallback(async (action, node) => {
    try {
      if (action === 'open') {
        if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
          await openExternalLibrary(store.activeExternalLibraryId, node?.path || '');
        } else {
          await openFolder(node?.path || '');
        }
        return;
      }
      if (store.librarySource === 'gdrive'
        && (action === 'new' || action === 'rename' || action === 'move'
          || action === 'copy' || action === 'delete' || action === 'explorer')) {
        notify('Google Drive libraries are read-only');
        return;
      }
      if (action === 'new') {
        const name = await prompt('New folder name', {
          title: 'New Folder',
          initialValue: 'New Folder',
        });
        if (!name) return;
        const path = node?.path ? `${node.path}/${name}` : name;
        await projectArtMkdir({ path });
        if (node?.path) setExpandedPath(node.path, true);
        await openFolder(path);
        setStatus(`Created folder “${name}”`);
        return;
      }
      if (action === 'rename') {
        if (!node?.path) return;
        const name = await prompt('Rename folder', {
          title: 'Rename',
          initialValue: node.name,
        });
        if (!name || name === node.name) return;
        await projectArtRename({ path: node.path, newName: name });
        const parent = node.path.includes('/')
          ? node.path.slice(0, node.path.lastIndexOf('/'))
          : '';
        await openFolder(parent ? `${parent}/${name}` : name);
        setStatus(`Renamed to “${name}”`);
        return;
      }
      if (action === 'move' || action === 'copy') {
        if (!node?.path) return;
        const toDir = await prompt('Destination folder path (blank = root)', {
          title: action === 'move' ? 'Move Folder' : 'Copy Folder',
          initialValue: '',
        });
        if (toDir == null) return;
        const dest = String(toDir).trim();
        if (action === 'move') {
          await projectArtMove({ from: node.path, toDir: dest });
          await openFolder(dest ? `${dest}/${node.name}` : node.name);
          setStatus(`Moved “${node.name}”`);
        } else {
          await projectArtCopy({ from: node.path, toDir: dest });
          await openFolder(dest);
          setStatus(`Copied “${node.name}”`);
        }
        return;
      }
      if (action === 'delete') {
        if (!node?.path) return;
        const ok = await confirm(`Delete folder “${node.name}” and its contents?`, {
          title: 'Delete folder',
          confirmLabel: 'Delete',
          tone: 'warning',
        });
        if (!ok) return;
        await projectArtDelete({ path: node.path, recursive: true });
        await openFolder('');
        setStatus(`Deleted “${node.name}”`);
        return;
      }
      if (action === 'explorer') {
        await projectArtOpenInExplorer({ path: node?.path || '' });
      }
      if (action === 'refresh') {
        if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
          await googleDriveRefreshLibrary(store.activeExternalLibraryId);
        } else {
          await openFolder(store.currentFolder || '');
        }
      }
      if (action === 'import') {
        if (store.librarySource === 'gdrive') {
          notify('Google Drive libraries are read-only');
          return;
        }
        fileRef.current?.click();
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    confirm, prompt, notify, setStatus, store.currentFolder,
    store.librarySource, store.activeExternalLibraryId,
    fileRef,
  ]);

  return {
    runFolderAction,
  };
}
