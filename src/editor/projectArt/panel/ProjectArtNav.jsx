import { useMemo, useState } from 'react';
import { suppressNativeImageMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import { PanelSearch } from '../../../ui/PanelSearch.jsx';
import { filterFolderTree } from '../../../assets/contentFolderSearch.js';
import { tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import { FolderTree } from '../ProjectArtFolderTree.jsx';
import {
  buildFolderMenuItems,
  buildProjectLibraryHeaderMenuItems,
} from '../projectArtMenus.js';
import {
  collapseAllExpandedPaths,
  openFolder,
  setViewAll,
  setViewFavorites,
  setViewRecent,
  setViewTag,
  toggleExpandedPath,
} from '../projectArtStore.js';
import { ProjectArtNavExternalLibraries } from './ProjectArtNavExternalLibraries.jsx';
import { ProjectArtNavCollections } from './ProjectArtNavCollections.jsx';
import { promptNewProjectArtFolder } from './promptNewProjectArtFolder.js';

export function ProjectArtNav({
  store,
  tagCounts,
  folderDrop,
  collections,
  selectedItems,
  openFromEvent,
  runFolderAction,
  prompt,
  alert,
  notify,
  setStatus,
  addExternalLibrary,
  collectionDropTarget,
  createNewCollection,
  runCollectionAction,
  onCollectionDragOver,
  onCollectionDragLeave,
  onDropOnNewCollection,
  onDropOnCollection,
  /** Nest under AI Assets Providers without a second panel chrome shell. */
  embedded = false,
  /**
   * Embedded rails that already have a Project Art title (Level Editor) hide this
   * head and put New on that title instead.
   */
  showEmbeddedHead = true,
  /** Tags list (Project Art Library keeps it; AI Assets hides it). */
  showTags = true,
  /** Canvas pins these below the folder tree; hide duplicates in the scroll body. */
  showExternalLibraries = true,
  showCollections = true,
}) {
  const [folderQuery, setFolderQuery] = useState('');
  const shownTree = useMemo(
    () => filterFolderTree(store.tree, folderQuery),
    [store.tree, folderQuery],
  );
  const shownExpanded = useMemo(() => {
    if (!folderQuery.trim()) return store.expandedPaths;
    const next = { ...(store.expandedPaths || {}) };
    const walk = (nodes) => {
      for (const node of nodes || []) {
        next[node.path] = true;
        walk(node.children);
      }
    };
    walk(shownTree);
    return next;
  }, [folderQuery, shownTree, store.expandedPaths]);

  const onNewFolder = () => promptNewProjectArtFolder({
    prompt,
    store,
    notify,
    setStatus,
    onBeforeOpen: () => setFolderQuery(''),
  });

  const body = (
    <div className={`bb-project-art__nav-body${embedded ? ' bb-project-art__nav-body--embedded' : ''}`}>
      <div
        className="bb-project-art__nav-section"
        {...tutorialProps('projectArt.nav.filters')}
        onContextMenu={(event) => {
          if (embedded) {
            if (event.target.closest('.bb-project-art__filter')) return;
          } else if (!event.target.closest('.bb-project-art__nav-section-title')) {
            return;
          }
          openFromEvent(event, buildProjectLibraryHeaderMenuItems({
            run: (action) => {
              if (action === 'all') setViewAll();
              if (action === 'recent') setViewRecent();
              if (action === 'favorites') setViewFavorites();
            },
          }));
        }}
      >
        {!embedded && (
          <span className="bb-project-art__nav-section-title">Project Library</span>
        )}
        <ul className={`bb-project-art__filter-list${embedded ? ' bb-project-art__filter-list--compact' : ''}`}>
          <li>
            <button
              type="button"
              className={`bb-project-art__filter${store.viewMode === 'all' ? ' is-active' : ''}`}
              onClick={() => setViewAll()}
            >
              All Assets
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`bb-project-art__filter${store.viewMode === 'recent' ? ' is-active' : ''}`}
              onClick={() => setViewRecent()}
            >
              Recent
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`bb-project-art__filter${store.viewMode === 'favorites' ? ' is-active' : ''}`}
              onClick={() => setViewFavorites()}
            >
              Favorites
            </button>
          </li>
        </ul>
      </div>

      <div
        className="bb-project-art__nav-section"
        onContextMenu={(event) => {
          if (!event.target.closest('.bb-project-art__nav-section-head')) return;
          openFromEvent(event, buildFolderMenuItems({
            node: { path: '', name: 'Project Art' },
            isRoot: true,
            run: (action) => runFolderAction(action, { path: '', name: 'Project Art' }),
          }));
        }}
      >
        <div className="bb-project-art__nav-section-head">
          <span className="bb-project-art__nav-section-title">Projects</span>
          <button
            type="button"
            className="bb-btn bb-btn--ghost bb-project-art__collapse-all"
            title="Collapse all folders"
            onClick={() => collapseAllExpandedPaths()}
          >
            Collapse All
          </button>
        </div>
        <div className="bb-panel-search-bar">
          <PanelSearch
            value={folderQuery}
            onChange={setFolderQuery}
            placeholder="Search folders"
            ariaLabel="Search folders"
            helpId="projectArt.folderSearch"
          />
        </div>
        <FolderTree
          nodes={shownTree}
          rootCount={store.rootCount}
          currentFolder={store.librarySource === 'local' ? store.currentFolder : null}
          expandedPaths={shownExpanded}
          viewMode={store.viewMode}
          onOpen={(path) => openFolder(path).catch((err) => notify(err.message))}
          onToggle={(path) => { if (!folderQuery.trim()) toggleExpandedPath(path); }}
          {...folderDrop.treeProps}
          onContextMenu={(event, node) => {
            openFromEvent(event, buildFolderMenuItems({
              node,
              isRoot: !node?.path,
              run: (action) => {
                if (action === 'new') setFolderQuery('');
                runFolderAction(action, node);
              },
            }));
          }}
        />
      </div>

      {showExternalLibraries ? (
        <ProjectArtNavExternalLibraries
          store={store}
          openFromEvent={openFromEvent}
          addExternalLibrary={addExternalLibrary}
          setStatus={setStatus}
          notify={notify}
          alert={alert}
        />
      ) : null}

      {showCollections ? (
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
      ) : null}

      {showTags && (
        <div
          className="bb-project-art__nav-section"
          {...tutorialProps('projectArt.nav.tags')}
          onContextMenu={suppressNativeImageMenu}
        >
          <span className="bb-project-art__nav-section-title">Tags</span>
          <ul className="bb-project-art__filter-list">
            {tagCounts.length === 0 && (
              <li className="bb-muted">No tags yet</li>
            )}
            {tagCounts.map(({ tag, count }) => (
              <li key={tag}>
                <button
                  type="button"
                  className={`bb-project-art__filter${
                    store.viewMode === 'tag' && store.tagFilter === tag ? ' is-active' : ''
                  }`}
                  onClick={() => setViewTag(tag)}
                  onContextMenu={suppressNativeImageMenu}
                >
                  <span>{tag}</span>
                  <span className="bb-muted">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="bb-project-art__nav bb-project-art__nav--embedded">
        {showEmbeddedHead ? (
          <div className="bb-project-art__nav-embedded-head">
            <span className="bb-project-art__nav-section-title">Project Art</span>
            <button type="button" className="bb-btn bb-btn--ghost" onClick={onNewFolder}>
              New
            </button>
          </div>
        ) : null}
        {body}
      </div>
    );
  }

  return (
    <aside className="bb-panel-chrome bb-project-art__nav">
      <div
        className="bb-panel-chrome__head"
        onContextMenu={(event) => {
          openFromEvent(event, buildFolderMenuItems({
            node: { path: '', name: 'Project Art' },
            isRoot: true,
            run: (action) => runFolderAction(action, { path: '', name: 'Project Art' }),
          }));
        }}
      >
        <span className="bb-panel-chrome__title">Library</span>
        <button type="button" className="bb-btn bb-btn--ghost" onClick={onNewFolder}>
          New
        </button>
      </div>
      <div className="bb-panel-chrome__body">
        {body}
      </div>
    </aside>
  );
}
