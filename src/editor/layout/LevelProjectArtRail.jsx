import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  artDragItemIds,
  isDriveArtItem,
  listArtItemsForFolderDrop,
  setProjectArtItemsDragData,
} from '../projectArt/projectArtDrag.js';
import { useProjectArtFolderDrop } from '../projectArt/useProjectArtFolderDrop.js';
import { ProjectArtNav } from '../projectArt/panel/ProjectArtNav.jsx';
import { useProjectArtLibraryView } from '../projectArt/panel/useProjectArtLibraryView.js';
import { useProjectArtFolderActions } from '../projectArt/panel/useProjectArtFolderActions.js';
import { useProjectArtImport } from '../projectArt/panel/useProjectArtImport.js';
import { useProjectArtCollections } from '../projectArt/panel/useProjectArtCollections.js';
import { useProjectArtItemActions } from '../projectArt/panel/useProjectArtItemActions.js';
import { useProjectArtExternalLibrary } from '../projectArt/panel/useProjectArtExternalLibrary.js';
import { ProjectArtRailGalleryHead } from '../projectArt/panel/ProjectArtRailThumbSize.jsx';
import { promptNewProjectArtFolder } from '../projectArt/panel/promptNewProjectArtFolder.js';
import { useProjectArtRailThumbSize } from '../projectArt/useProjectArtRailThumbSize.js';
import { buildImageMenuItems } from '../projectArt/projectArtMenus.js';
import { editImage, imageSourceFromProjectArt } from '../imageEdit/imageEditLaunch.js';
import {
  clearGenerationReferencesWarning,
  getAiAssetsUiState,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  getPrimarySelectedItem,
  getProjectArtState,
  getSelectedItems,
  projectArtBootstrap,
  projectArtFullImageUrl,
  projectArtPreviewUrl,
  rangeShift,
  refreshExternalLibraries,
  selectOnly,
  subscribeProjectArt,
  toggleCtrl,
} from '../projectArt/projectArtStore.js';

/**
 * Project Art pane under the Level Editor Content Browser: library nav, thumbs, RMB generation.
 */
export function LevelProjectArtRail() {
  const [store, setStore] = useState(() => getProjectArtState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const galleryRef = useRef(null);
  const [thumbSize, onThumbSize, thumbMax] = useProjectArtRailThumbSize(galleryRef);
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
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);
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
  useEffect(() => {
    if (aiUi.generationReferencesWarning) {
      notify(aiUi.generationReferencesWarning);
      clearGenerationReferencesWarning();
    }
  }, [aiUi.generationReferencesWarning, notify]);

  const { collections, tagCounts, entries } = useProjectArtLibraryView({ store });
  const selectedItems = getSelectedItems();
  const primary = getPrimarySelectedItem();

  const { runFolderAction } = useProjectArtFolderActions({
    store, fileRef, confirm, prompt, notify, setStatus,
  });
  const { importFiles } = useProjectArtImport({ store, notify, setStatus });
  const {
    collectionDropTarget,
    resolveCollectionEligibleFromItems,
    runCollectionAction,
    onCollectionDragOver,
    onCollectionDragLeave,
    onDropOnCollection,
    onDropOnNewCollection,
    createNewCollection,
  } = useProjectArtCollections({ store, selectedItems, confirm, prompt, notify, setStatus });
  const { runItemAction } = useProjectArtItemActions({
    store,
    aiUi,
    selectedItems,
    primary,
    collections,
    confirm,
    prompt,
    notify,
    setStatus,
    openFromEvent,
    runFolderAction,
    resolveCollectionEligibleFromItems,
  });
  const { addExternalLibrary } = useProjectArtExternalLibrary({ prompt, setStatus, notify });

  const images = useMemo(
    () => entries
      .filter((entry) => entry?.type === 'file' && entry.item?.id)
      .map((entry) => entry.item),
    [entries],
  );
  const selectedSet = useMemo(
    () => new Set(store.selectedIds || []),
    [store.selectedIds],
  );

  return (
    <div className="bb-level-project-art">
      <div className="bb-level-project-art__head">
        <span {...helpProps('content.projectArt')}>Project Art</span>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          onClick={() => {
            void promptNewProjectArtFolder({ prompt, store, notify, setStatus });
          }}
        >
          New
        </button>
      </div>
      <div
        className="bb-level-project-art__body"
        style={{ '--bb-level-pa-thumb-size': `${thumbSize}px` }}
      >
        <ProjectArtNav
          embedded
          showEmbeddedHead={false}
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
        <div ref={galleryRef} className="bb-project-art-rail__gallery">
        <ProjectArtRailGalleryHead value={thumbSize} onChange={onThumbSize} max={thumbMax} />
        {images.length > 0 && (
          <div className="bb-level-project-art__thumbs" role="list" aria-label="Folder images">
            {images.map((item) => {
              const url = projectArtPreviewUrl(item);
              const selected = selectedSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`bb-level-project-art__thumb is-draggable${selected ? ' is-selected' : ''}`}
                  draggable
                  title={item.title || item.relativePath || item.id}
                  aria-label={item.title || item.relativePath || item.id}
                  onDragStart={(e) => {
                    const ids = artDragItemIds(store.selectedIds, item.id);
                    const includesDrive = ids.some((id) => {
                      if (id === item.id) return isDriveArtItem(item);
                      const other = images.find((img) => img.id === id);
                      return isDriveArtItem(other);
                    });
                    setProjectArtItemsDragData(e.dataTransfer, ids, { includesDrive });
                  }}
                  onDragEnd={() => {
                    folderDrop.clear?.();
                  }}
                  onClick={(e) => {
                    if (e.shiftKey) rangeShift(item.id);
                    else if (e.ctrlKey || e.metaKey) toggleCtrl(item.id);
                    else selectOnly(item.id);
                  }}
                  onDoubleClick={() => {
                    selectOnly(item.id);
                    editImage(imageSourceFromProjectArt(item, projectArtFullImageUrl(item)));
                  }}
                  onContextMenu={(event) => {
                    if (!store.selectedIds.includes(item.id)) selectOnly(item.id);
                    const multiCount = store.selectedIds.includes(item.id)
                      ? Math.max(1, store.selectedIds.length)
                      : 1;
                    openFromEvent(event, buildImageMenuItems({
                      item,
                      multiCount,
                      collections,
                      run: (action, extra) => runItemAction(action, item, extra),
                    }));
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
          <p className="bb-muted bb-level-project-art__empty">
            {store.busy ? 'Loading…' : 'No images in this view — pick a folder above'}
          </p>
        )}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          if (files.length) void importFiles(files);
        }}
      />
    </div>
  );
}
