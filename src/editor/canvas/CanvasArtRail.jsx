import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { listArtItemsForFolderDrop, setProjectArtItemsDragData } from '../projectArt/projectArtDrag.js';
import { useProjectArtFolderDrop } from '../projectArt/useProjectArtFolderDrop.js';
import { ProjectArtNav } from '../projectArt/panel/ProjectArtNav.jsx';
import { ProjectArtNavExternalLibraries } from '../projectArt/panel/ProjectArtNavExternalLibraries.jsx';
import { ProjectArtNavCollections } from '../projectArt/panel/ProjectArtNavCollections.jsx';
import { useProjectArtLibraryView } from '../projectArt/panel/useProjectArtLibraryView.js';
import { useProjectArtFolderActions } from '../projectArt/panel/useProjectArtFolderActions.js';
import { useProjectArtCollections } from '../projectArt/panel/useProjectArtCollections.js';
import { useProjectArtExternalLibrary } from '../projectArt/panel/useProjectArtExternalLibrary.js';
import { useProjectArtImport } from '../projectArt/panel/useProjectArtImport.js';
import {
  getProjectArtState,
  getSelectedItems,
  projectArtBootstrap,
  projectArtPreviewUrl,
  refreshExternalLibraries,
  subscribeProjectArt,
} from '../projectArt/projectArtStore.js';

const THUMB_SIZE_KEY = 'bloodbound.canvas.artThumbSize';
const THUMB_SIZE_MIN = 40;
const THUMB_SIZE_MAX = 96;
const THUMB_SIZE_DEFAULT = 56;

function loadThumbSize() {
  try {
    const n = Number(localStorage.getItem(THUMB_SIZE_KEY));
    if (Number.isFinite(n)) {
      return Math.min(THUMB_SIZE_MAX, Math.max(THUMB_SIZE_MIN, Math.round(n)));
    }
  } catch {
    /* ignore */
  }
  return THUMB_SIZE_DEFAULT;
}

/**
 * Canvas left rail — Project Art Library / Projects / External Libraries / Collections
 * (no tags), size slider, then a tight thumb strip to drag onto the board.
 */
export function CanvasArtRail() {
  const [store, setStore] = useState(() => getProjectArtState());
  const [thumbSize, setThumbSize] = useState(loadThumbSize);
  const { confirm, prompt, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { notify, setStatus } = useAssetBrowser();
  const fileRef = useRef(null);
  const loadedRef = useRef(false);

  const folderDrop = useProjectArtFolderDrop({
    items: listArtItemsForFolderDrop(store),
    notify,
    setStatus,
  });

  useEffect(() => subscribeProjectArt(setStore), []);
  useEffect(() => {
    if (loadedRef.current) return undefined;
    loadedRef.current = true;
    projectArtBootstrap().catch((err) => notify(err.message));
    return undefined;
  }, [notify]);
  useEffect(() => {
    refreshExternalLibraries().catch(() => {});
    const onFocus = () => { refreshExternalLibraries().catch(() => {}); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const { collections, tagCounts, entries } = useProjectArtLibraryView({ store });
  const selectedItems = getSelectedItems();

  const { runFolderAction } = useProjectArtFolderActions({
    store, fileRef, confirm, prompt, notify, setStatus,
  });
  const { importFiles } = useProjectArtImport({ store, notify, setStatus });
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

  const onThumbSize = (value) => {
    const next = Math.min(THUMB_SIZE_MAX, Math.max(THUMB_SIZE_MIN, Math.round(Number(value) || THUMB_SIZE_DEFAULT)));
    setThumbSize(next);
    try {
      localStorage.setItem(THUMB_SIZE_KEY, String(next));
    } catch {
      /* ignore */
    }
  };

  return (
    <aside className="bb-canvas-rail bb-ai-assets__art-nav" aria-label="Project Art">
      <div className="bb-canvas-rail__nav">
        <ProjectArtNav
          embedded
          showTags={false}
          showExternalLibraries={false}
          showCollections={false}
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
      </div>

      {/* Pinned under the folder tree (not clipped by the nav scroll) so Drive + Collections stay visible. */}
      <div className="bb-canvas-rail__pinned">
        <ProjectArtNavExternalLibraries
          store={store}
          openFromEvent={openFromEvent}
          addExternalLibrary={addExternalLibrary}
          setStatus={setStatus}
          notify={notify}
          alert={alert}
        />
        <ProjectArtNavCollections
          store={store}
          collections={collections}
          selectedItems={selectedItems}
          openFromEvent={openFromEvent}
          collectionDropTarget={collectionDropTarget}
          createNewCollection={createNewCollection}
          runCollectionAction={runCollectionAction}
          onCollectionDragOver={onCollectionDragOver}
          onCollectionDragLeave={onCollectionDragLeave}
          onDropOnNewCollection={onDropOnNewCollection}
          onDropOnCollection={onDropOnCollection}
        />
      </div>

      <div className="bb-canvas-rail__thumbs-tools">
        <label className="bb-canvas-rail__size" title="Thumbnail size">
          <span>Size</span>
          <input
            type="range"
            min={THUMB_SIZE_MIN}
            max={THUMB_SIZE_MAX}
            step={4}
            value={thumbSize}
            aria-label="Thumbnail size"
            onChange={(e) => onThumbSize(e.target.value)}
          />
        </label>
      </div>

      {images.length > 0 ? (
        <div
          className="bb-ai-assets__art-thumbs bb-canvas-rail__thumbs"
          role="list"
          aria-label="Folder images"
          style={{
            '--bb-canvas-thumb-size': `${thumbSize}px`,
            gridTemplateColumns: `repeat(auto-fill, minmax(${thumbSize}px, 1fr))`,
            gridAutoRows: `${thumbSize}px`,
          }}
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
                title={`Drag onto the board — ${item.title || item.relativePath || item.id}`}
                onDragStart={(e) => {
                  setProjectArtItemsDragData(e.dataTransfer, [item.id], {
                    includesDrive: item.source === 'gdrive' || Boolean(item.driveFileId),
                  });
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
      ) : (
        <p className="bb-muted bb-ai-assets__art-empty bb-canvas-rail__empty">
          {store.busy ? 'Loading…' : 'No images in this view — pick a folder, library, or collection above'}
        </p>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          if (files.length) void importFiles(files);
        }}
      />
    </aside>
  );
}
