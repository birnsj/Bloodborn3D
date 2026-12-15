import {
  useEffect,
  useRef,
  useState,
} from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  LIBRARY_THUMB_SIZE_DEFAULT,
  clearGenerationReferencesWarning,
  getAiAssetsUiState,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import { listArtItemsForFolderDrop } from './projectArtDrag.js';
import { useProjectArtFolderDrop } from './useProjectArtFolderDrop.js';
import { ColumnResizeHandle } from './projectArtPanelChrome.jsx';
import {
  PROJECT_ART_LEFT_MAX,
  PROJECT_ART_LEFT_MIN,
  PROJECT_ART_RIGHT_MAX,
  PROJECT_ART_RIGHT_MIN,
  clamp,
} from './projectArtPanelHelpers.js';
import {
  getPrimarySelectedItem,
  getSelectedItems,
  projectArtBootstrap,
  subscribeProjectArt,
  getProjectArtState,
  refreshExternalLibraries,
} from './projectArtStore.js';
import { ArtPreviewDetail } from './ArtPreviewDetail.jsx';
import { useProjectArtLibraryView } from './panel/useProjectArtLibraryView.js';
import { useProjectArtFolderActions } from './panel/useProjectArtFolderActions.js';
import { useProjectArtImport } from './panel/useProjectArtImport.js';
import { useProjectArtCollections } from './panel/useProjectArtCollections.js';
import { useProjectArtItemActions } from './panel/useProjectArtItemActions.js';
import { useProjectArtExternalLibrary } from './panel/useProjectArtExternalLibrary.js';
import { ProjectArtNav } from './panel/ProjectArtNav.jsx';
import { ProjectArtCenter } from './panel/ProjectArtCenter.jsx';

export function ProjectArtLibraryPanel() {
  const [store, setStore] = useState(() => getProjectArtState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const { confirm, prompt, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { notify, setStatus } = useAssetBrowser();
  const fileRef = useRef(null);
  const loadedRef = useRef(false);
  const rootRef = useRef(null);
  const [leftW, setLeftW] = useState(220);
  const [rightW, setRightW] = useState(360);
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
  // Re-sync Drive auth/libraries when returning to the panel (tokens may change out-of-band).
  useEffect(() => {
    refreshExternalLibraries().catch(() => {});
    const onFocus = () => {
      refreshExternalLibraries().catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    if (aiUi.generationReferencesWarning) {
      notify(aiUi.generationReferencesWarning);
      clearGenerationReferencesWarning();
    }
  }, [aiUi.generationReferencesWarning, notify]);

  const { entries, collections, tagCounts, itemCount, breadcrumb } = useProjectArtLibraryView({ store });
  const primary = getPrimarySelectedItem();
  const selectedItems = getSelectedItems();
  const thumbSize = Number(aiUi.libraryThumbSize) || LIBRARY_THUMB_SIZE_DEFAULT;
  const selectedCount = store.selectedIds.length;

  const { runFolderAction } = useProjectArtFolderActions({
    store, fileRef, confirm, prompt, notify, setStatus,
  });
  const { importTargetLabel, importFiles } = useProjectArtImport({ store, notify, setStatus });
  const {
    collectionDropTarget,
    setCollectionDropTarget,
    resolveCollectionEligibleFromItems,
    runCollectionAction,
    onCollectionDragOver,
    onCollectionDragLeave,
    onDropOnCollection,
    onDropOnNewCollection,
    createNewCollection,
  } = useProjectArtCollections({ store, selectedItems, confirm, prompt, notify, setStatus });
  const { runItemAction, openSelectedItemMenu, openGalleryPaneMenu } = useProjectArtItemActions({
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

  return (
    <div
      ref={rootRef}
      className="bb-project-art"
      style={{
        '--bb-pa-left-w': `${leftW}px`,
        '--bb-pa-right-w': `${rightW}px`,
        '--bb-pa-thumb-size': `${thumbSize}px`,
      }}
    >
      <ProjectArtNav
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

      <ColumnResizeHandle
        ariaLabel="Resize folders column"
        onDelta={(delta) => setLeftW((w) => clamp(w + delta, PROJECT_ART_LEFT_MIN, PROJECT_ART_LEFT_MAX))}
      />

      <ProjectArtCenter
        store={store}
        aiUi={aiUi}
        breadcrumb={breadcrumb}
        entries={entries}
        itemCount={itemCount}
        selectedCount={selectedCount}
        thumbSize={thumbSize}
        importTargetLabel={importTargetLabel}
        fileRef={fileRef}
        importFiles={importFiles}
        selectedItems={selectedItems}
        collections={collections}
        folderDrop={folderDrop}
        setCollectionDropTarget={setCollectionDropTarget}
        openFromEvent={openFromEvent}
        openGalleryPaneMenu={openGalleryPaneMenu}
        runFolderAction={runFolderAction}
        runItemAction={runItemAction}
        prompt={prompt}
        confirm={confirm}
        notify={notify}
        setStatus={setStatus}
      />

      <ColumnResizeHandle
        ariaLabel="Resize preview column"
        onDelta={(delta) => setRightW((w) => clamp(w - delta, PROJECT_ART_RIGHT_MIN, PROJECT_ART_RIGHT_MAX))}
      />

      <section className="bb-panel-chrome bb-project-art__detail">
        <div
          className="bb-panel-chrome__head"
          onContextMenu={openSelectedItemMenu}
        >
          <span className="bb-panel-chrome__title">Preview</span>
        </div>
        <div className="bb-panel-chrome__body bb-project-art__detail-body">
          <ArtPreviewDetail
            item={primary}
            selectedItems={selectedItems}
            trayRefs={aiUi.generationReferences}
            selectedTemplateId={aiUi.selectedPromptTemplateId}
            currentFolder={store.currentFolder}
            collections={collections}
            busy={store.busy}
            notify={notify}
            setStatus={setStatus}
            openFromEvent={openFromEvent}
            runItemAction={runItemAction}
          />
        </div>
      </section>
    </div>
  );
}
