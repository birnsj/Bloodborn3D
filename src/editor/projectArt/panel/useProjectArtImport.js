// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useCallback } from 'react';
import {
  autoTagsForImport,
  resolveImportFolder,
} from '../importPlacement.js';
import { projectArtImportImage } from '../projectArtStore.js';

export function useProjectArtImport({
  store,
  notify,
  setStatus,
}) {
  // Button and drag-and-drop share this: file into the viewed folder (or Imports), tag from folder + filename.
  const importTargetFolder = resolveImportFolder({
    viewMode: store.viewMode,
    currentFolder: store.currentFolder,
  });
  const importTargetLabel = `“${importTargetFolder}”`;
  const importFiles = useCallback(async (files) => {
    if (store.librarySource === 'gdrive') {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return;
    }
    let done = 0;
    for (const file of files) {
      try {
        await projectArtImportImage({
          folder: importTargetFolder,
          file,
          title: file.name.replace(/\.[^.]+$/, ''),
          tags: autoTagsForImport({ folder: importTargetFolder, fileName: file.name }),
        });
        done += 1;
      } catch (err) {
        notify(err.message);
      }
    }
    if (done) setStatus(`Imported ${done} file(s) into ${importTargetFolder}`);
  }, [store.librarySource, importTargetFolder, notify, setStatus]);

  return {
    importTargetLabel,
    importFiles,
  };
}
