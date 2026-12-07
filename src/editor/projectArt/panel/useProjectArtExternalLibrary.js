// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useCallback } from 'react';
import {
  openExternalLibrary,
  googleDriveAddLibrary,
} from '../projectArtStore.js';

export function useProjectArtExternalLibrary({
  prompt,
  setStatus,
  notify,
}) {
  const addExternalLibrary = useCallback(async () => {
    const url = await prompt('Google Drive folder URL', {
      title: 'Add Google Drive Folder',
      initialValue: '',
      placeholder: 'https://drive.google.com/drive/folders/…',
    });
    if (!url) return;
    try {
      setStatus('Adding Google Drive folder…');
      const res = await googleDriveAddLibrary(url);
      setStatus(`Connected “${res.library?.name || 'Google Drive'}”`);
      if (res.library?.id) {
        await openExternalLibrary(res.library.id, '');
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [prompt, setStatus, notify]);

  return {
    addExternalLibrary,
  };
}
