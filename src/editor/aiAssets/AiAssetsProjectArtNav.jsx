import { useMemo, useRef } from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { listArtItemsForFolderDrop, setProjectArtItemsDragData } from '../projectArt/projectArtDrag.js';
import { useProjectArtFolderDrop } from '../projectArt/useProjectArtFolderDrop.js';
import { ProjectArtNav } from '../projectArt/panel/ProjectArtNav.jsx';
import { useProjectArtLibraryView } from '../projectArt/panel/useProjectArtLibraryView.js';
import { useProjectArtFolderActions } from '../projectArt/panel/useProjectArtFolderActions.js';
import { useProjectArtCollections } from '../projectArt/panel/useProjectArtCollections.js';
import { useProjectArtExternalLibrary } from '../projectArt/panel/useProjectArtExternalLibrary.js';
import { ProjectArtRailGalleryHead } from '../projectArt/panel/ProjectArtRailThumbSize.jsx';
import { useProjectArtRailThumbSize } from '../projectArt/useProjectArtRailThumbSize.js';
import { addItemsAsGenerationReferences } from '../projectArt/generationHandoff.js';
import {
  getSelectedItems,
  projectArtPreviewUrl,
} from '../projectArt/projectArtStore.js';
import { useProjectArtRailStore } from '../projectArt/panel/useProjectArtRailStore.js';

/**
 * Full Project Art pane in the AI Assets left rail (filters, Projects tree with
 * Collapse All, Drive, collections) plus a thumb strip to drag onto generation refs.
 */
export function AiAssetsProjectArtNav() {
  const galleryRef = useRef(null);
  const [thumbSize, onThumbSize, thumbMax] = useProjectArtRailThumbSize(galleryRef);
  const { confirm, prompt, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { notify, setStatus } = useAssetBrowser();
  const store = useProjectArtRailStore(notify);
  const fileRef = useRef(null);

  const folderDrop = useProjectArtFolderDrop({
    items: listArtItemsForFolderDrop(store),
    notify,
    setStatus,
  });

  const { collections, tagCounts, entries } = useProjectArtLibraryView({ store });
  const selectedItems = getSelectedItems();

  const { runFolderAction } = useProjectArtFolderActions({
    store, fileRef, confirm, prompt, notify, setStatus,
  });
  const {
    collectionDropTarget,
    runCollectionAction,
    onCollectionDragOver,
    onCollectionDragLeave,
    onDropOnCollection,
    onDropOnNewCollection,
    createNewCollection,
  } = useProjectArtCollections({ store, selectedItems, confirm, prompt, notify, setStatus });
  const { addExternalLibrary } = useProjectArtExternalLibrary({ prompt, setStatus, notify });

  const images = useMemo(
    () => entries
      .filter((entry) => entry?.type === 'file' && entry.item?.id)
      .map((entry) => entry.item),
    [entries],
  );

  return (
    <div className="bb-ai-assets__art-nav">
      <ProjectArtNav
        embedded
        showTags={false}
        store={store}
        tagCounts={tagCounts}
        folderDrop={folderDrop}
        collections={collections}
        selectedItems={selectedItems}
        openFromEvent={openFromEvent}
        runFolderAction={runFolderAction}
        prompt={prompt}
        alert={alert}
        notify={notify}
        setStatus={setStatus}
        addExternalLibrary={addExternalLibrary}
        collectionDropTarget={collectionDropTarget}
        createNewCollection={createNewCollection}
        runCollectionAction={runCollectionAction}
        onCollectionDragOver={onCollectionDragOver}
        onCollectionDragLeave={onCollectionDragLeave}
        onDropOnNewCollection={onDropOnNewCollection}
        onDropOnCollection={onDropOnCollection}
      />
      <div
        ref={galleryRef}
        className="bb-project-art-rail__gallery"
        style={{ '--bb-ai-assets-thumb-size': `${thumbSize}px` }}
      >
      <ProjectArtRailGalleryHead value={thumbSize} onChange={onThumbSize} max={thumbMax} />
      {images.length > 0 && (
        <div
          className="bb-ai-assets__art-thumbs"
          role="list"
          aria-label="Folder images"
        >
          {images.map((item) => {
            const url = projectArtPreviewUrl(item);
            return (
              <button
                key={item.id}
                type="button"
                className="bb-ai-assets__art-thumb is-draggable"
                role="listitem"
                draggable
                title={'Drag onto Reference image, or click to pin "' + (item.title || item.relativePath) + '"'}
                onDragStart={(e) => {
                  setProjectArtItemsDragData(e.dataTransfer, [item.id], {
                    includesDrive: item.source === 'gdrive' || Boolean(item.driveFileId),
                  });
                }}
                onClick={() => {
                  addItemsAsGenerationReferences([item]);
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
      {images.length === 0 && (
        <p className="bb-muted bb-ai-assets__art-empty">
          {store.busy ? 'Loading…' : 'No images in this view — pick a folder above'}
        </p>
      )}
      </div>
    </div>
  );
}