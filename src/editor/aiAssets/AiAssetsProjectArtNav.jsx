import { useEffect, useMemo, useState } from 'react';
import { FolderTree } from '../projectArt/ProjectArtFolderTree.jsx';
import {
  getProjectArtState,
  openFolder,
  projectArtBootstrap,
  projectArtPreviewUrl,
  subscribeProjectArt,
  toggleExpandedPath,
} from '../projectArt/projectArtStore.js';
import { addGenerationReferences } from './aiAssetsUiStore.js';

/**
 * Project Art folders in the AI Assets left rail — browse folders and pin images
 * into the generation reference tray without leaving the workspace.
 */
export function AiAssetsProjectArtNav() {
  const [store, setStore] = useState(() => getProjectArtState());
  useEffect(() => subscribeProjectArt(setStore), []);
  useEffect(() => {
    if (store.loaded && Array.isArray(store.tree) && store.tree.length > 0) return undefined;
    projectArtBootstrap().catch(() => {});
    return undefined;
  }, [store.loaded, store.tree]);

  const images = useMemo(() => {
    if (store.librarySource !== 'local') return [];
    return (store.folderEntries || [])
      .filter((entry) => entry?.type === 'file' && entry.item?.id && entry.item?.relativePath)
      .map((entry) => entry.item);
  }, [store.folderEntries, store.librarySource]);

  const currentFolder = store.librarySource === 'local' ? store.currentFolder : '';

  return (
    <div className="bb-ai-assets__art-nav">
      <div className="bb-ai-assets__category-label">
        <span>Project Art</span>
      </div>
      <FolderTree
        nodes={store.tree}
        rootCount={store.rootCount}
        currentFolder={currentFolder}
        expandedPaths={store.expandedPaths}
        viewMode="folder"
        onOpen={(path) => { openFolder(path).catch(() => {}); }}
        onToggle={toggleExpandedPath}
      />
      {images.length > 0 && (
        <div className="bb-ai-assets__art-thumbs" role="list" aria-label="Folder images">
          {images.map((item) => {
            const url = projectArtPreviewUrl(item);
            return (
              <button
                key={item.id}
                type="button"
                className="bb-ai-assets__art-thumb"
                role="listitem"
                title={`Add “${item.title || item.relativePath}” to generation references`}
                onClick={() => {
                  addGenerationReferences([{
                    id: item.id,
                    relativePath: item.relativePath,
                    title: item.title || item.relativePath,
                    source: 'project-art',
                  }]);
                }}
              >
                {url ? (
                  <img src={url} alt="" draggable={false} />
                ) : (
                  <span className="bb-muted">?</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {store.librarySource === 'local' && images.length === 0 && (
        <p className="bb-muted bb-ai-assets__art-empty">
          {store.busy ? 'Loading…' : 'No images in this folder'}
        </p>
      )}
    </div>
  );
}
