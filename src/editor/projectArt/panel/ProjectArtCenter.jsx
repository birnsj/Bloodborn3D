import { tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import {
  LIBRARY_THUMB_SIZE_MAX,
  LIBRARY_THUMB_SIZE_MIN,
  setLibraryThumbSize,
} from '../../aiAssets/aiAssetsUiStore.js';
import {
  buildFolderMenuItems,
  buildImageMenuItems,
} from '../projectArtMenus.js';
import {
  deselectAll,
  openExternalLibrary,
  openFolder,
  rangeShift,
  selectAll,
  selectOnly,
  setSelection,
  setSortMode,
  toggleCtrl,
  search as projectArtSearch,
  searchExternal as projectArtSearchExternal,
  loadMoreExternalFolder,
} from '../projectArtStore.js';
import { ArtGallery } from '../ProjectArtGallery.jsx';
import { GenerationReferencesTray } from '../GenerationReferencesTray.jsx';

export function ProjectArtCenter({
  store,
  aiUi,
  breadcrumb,
  entries,
  itemCount,
  selectedCount,
  thumbSize,
  importTargetLabel,
  fileRef,
  importFiles,
  selectedItems,
  collections,
  folderDrop,
  setCollectionDropTarget,
  openFromEvent,
  openGalleryPaneMenu,
  runFolderAction,
  runItemAction,
  prompt,
  confirm,
  notify,
  setStatus,
}) {
  return (
    <section className="bb-panel-chrome bb-project-art__center">
      <div
        className="bb-panel-chrome__head bb-project-art__center-head"
        onContextMenu={(event) => {
          if (event.target.closest('button, input, select, textarea, a')) return;
          openGalleryPaneMenu(event);
        }}
      >
        <nav className="bb-project-art__breadcrumb" aria-label="Path">
          {breadcrumb.map((crumb, i) => (
            <span key={`${crumb.path}-${crumb.label}`} className="bb-project-art__crumb">
              {i > 0 && <span className="bb-muted"> / </span>}
              {crumb.path != null ? (
                <button
                  type="button"
                  className="bb-project-art__crumb-btn"
                  onClick={() => {
                    if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
                      openExternalLibrary(store.activeExternalLibraryId, crumb.path)
                        .catch((err) => notify(err.message));
                    } else {
                      openFolder(crumb.path).catch((err) => notify(err.message));
                    }
                  }}
                >
                  {crumb.label}
                </button>
              ) : (
                <span>{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
        <div className="bb-project-art__toolbar">
          <input
            className="bb-input bb-project-art__search"
            placeholder="Search…"
            value={store.searchQuery}
            onChange={(e) => {
              const q = e.target.value;
              if (store.librarySource === 'gdrive') {
                // Client-side filter of the currently loaded Drive folder page.
                projectArtSearchExternal(q);
              } else {
                projectArtSearch(q).catch((err) => notify(err.message));
              }
            }}
          />
          <select
            className="bb-select"
            value={store.sortMode}
            onChange={(e) => setSortMode(e.target.value)}
            aria-label="Sort"
          >
            <option value="name">Name</option>
            <option value="date">Date</option>
            <option value="rating">Rating</option>
          </select>
          <button
            type="button"
            className="bb-btn"
            disabled={store.busy || store.librarySource === 'gdrive'}
            title={
              store.librarySource === 'gdrive'
                ? 'Google Drive folders are read-only — Copy to Project Art Library first'
                : `Import images — filed in ${importTargetLabel}, tagged automatically`
            }
            onClick={() => fileRef.current?.click()}
            {...tutorialProps('projectArt.import')}
          >
            Import
          </button>
        </div>
      </div>

      <div className="bb-panel-chrome__body bb-project-art__center-body">
        <ArtGallery
          entries={entries}
          selectedIds={store.selectedIds}
          busy={store.busy}
          onSelectOnly={selectOnly}
          onToggleCtrl={toggleCtrl}
          onRangeShift={rangeShift}
          onSelectAll={selectAll}
          onDeselectAll={deselectAll}
          onSetSelection={setSelection}
          onOpenFolder={(path) => {
            if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
              openExternalLibrary(store.activeExternalLibraryId, path)
                .catch((err) => notify(err.message));
            } else {
              openFolder(path).catch((err) => notify(err.message));
            }
          }}
          onFolderContextMenu={(event, entry) => {
            openFromEvent(event, buildFolderMenuItems({
              node: { path: entry.path, name: entry.name },
              isRoot: false,
              readOnly: store.librarySource === 'gdrive' || entry.source === 'gdrive',
              run: (action) => runFolderAction(action, { path: entry.path, name: entry.name }),
            }));
          }}
          onItemContextMenu={(event, item) => {
            // Preserve multi-select: only replace selection when RMB target is outside it.
            if (!store.selectedIds.includes(item.id)) selectOnly(item.id);
            openFromEvent(event, buildImageMenuItems({
              item,
              multiCount: store.selectedIds.includes(item.id)
                ? Math.max(1, store.selectedIds.length)
                : 1,
              collections,
              run: (action, extra) => runItemAction(action, item, extra),
            }));
          }}
          onBackgroundContextMenu={openGalleryPaneMenu}
          onImportFiles={importFiles}
          onArtDragEnd={() => { setCollectionDropTarget(null); folderDrop.clear(); }}
          folderDropEnabled={store.librarySource !== 'gdrive'}
          folderDropTarget={folderDrop.dropTarget}
          onFolderItemsDragOver={folderDrop.onFolderDragOver}
          onFolderItemsDragLeave={folderDrop.onFolderDragLeave}
          onFolderItemsDrop={folderDrop.onDropOnFolder}
          notify={notify}
        />
        {store.librarySource === 'gdrive' && store.externalNextPageToken && (
          <div className="bb-project-art__load-more">
            <button
              type="button"
              className="bb-btn"
              disabled={store.busy}
              onClick={() => {
                loadMoreExternalFolder()
                  .then(() => setStatus('Loaded more Google Drive items'))
                  .catch((err) => notify(err.message));
              }}
            >
              Load more
            </button>
          </div>
        )}
      </div>

      <div className="bb-project-art__status">
        <span>
          {itemCount}
          {' '}
          item
          {itemCount === 1 ? '' : 's'}
          {' | '}
          {selectedCount}
          {' '}
          selected
        </span>
        <label className="bb-project-art__size" title="Thumbnail size">
          <span className="bb-muted">Size</span>
          <input
            type="range"
            min={LIBRARY_THUMB_SIZE_MIN}
            max={LIBRARY_THUMB_SIZE_MAX}
            step={4}
            value={thumbSize}
            onChange={(e) => setLibraryThumbSize(Number(e.target.value))}
            aria-label="Gallery thumbnail size"
          />
        </label>
      </div>

      <GenerationReferencesTray
        refs={aiUi.generationReferences}
        selectedItems={selectedItems}
        notify={notify}
        setStatus={setStatus}
        prompt={prompt}
        confirm={confirm}
        openFromEvent={openFromEvent}
      />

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
    </section>
  );
}
