import { suppressNativeImageMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import { tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import { FolderTree } from '../ProjectArtFolderTree.jsx';
import {
  buildFolderMenuItems,
  buildProjectLibraryHeaderMenuItems,
} from '../projectArtMenus.js';
import {
  openFolder,
  projectArtMkdir,
  setViewAll,
  setViewFavorites,
  setViewRecent,
  setViewTag,
  toggleExpandedPath,
} from '../projectArtStore.js';
import { ProjectArtNavExternalLibraries } from './ProjectArtNavExternalLibraries.jsx';
import { ProjectArtNavCollections } from './ProjectArtNavCollections.jsx';

export function ProjectArtNav({
  store,
  tagCounts,
  folderDrop,
  collections,
  selectedItems,
  openFromEvent,
  runFolderAction,
  prompt,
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
}) {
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
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          onClick={async () => {
            const name = await prompt('New folder name', {
              title: 'New Folder',
              initialValue: 'New Folder',
            });
            if (!name) return;
            const parent = store.currentFolder || '';
            const path = parent ? `${parent}/${name}` : name;
            try {
              await projectArtMkdir({ path });
              await openFolder(path);
              setStatus(`Created folder “${name}”`);
            } catch (err) {
              notify(err.message);
            }
          }}
        >
          New
        </button>
      </div>
      <div className="bb-panel-chrome__body bb-project-art__nav-body">
        <div
          className="bb-project-art__nav-section"
          {...tutorialProps('projectArt.nav.filters')}
          onContextMenu={(event) => {
            if (!event.target.closest('.bb-project-art__nav-section-title')) return;
            openFromEvent(event, buildProjectLibraryHeaderMenuItems({
              run: (action) => {
                if (action === 'all') setViewAll();
                if (action === 'recent') setViewRecent();
                if (action === 'favorites') setViewFavorites();
              },
            }));
          }}
        >
          <span className="bb-project-art__nav-section-title">Project Library</span>
          <ul className="bb-project-art__filter-list">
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
            if (!event.target.closest('.bb-project-art__nav-section-title')) return;
            openFromEvent(event, buildFolderMenuItems({
              node: { path: '', name: 'Project Art' },
              isRoot: true,
              run: (action) => runFolderAction(action, { path: '', name: 'Project Art' }),
            }));
          }}
        >
          <span className="bb-project-art__nav-section-title">Projects</span>
          <FolderTree
            nodes={store.tree}
            rootCount={store.rootCount}
            currentFolder={store.librarySource === 'local' ? store.currentFolder : null}
            expandedPaths={store.expandedPaths}
            viewMode={store.viewMode}
            onOpen={(path) => openFolder(path).catch((err) => notify(err.message))}
            onToggle={toggleExpandedPath}
            {...folderDrop.treeProps}
            onContextMenu={(event, node) => {
              openFromEvent(event, buildFolderMenuItems({
                node,
                isRoot: !node?.path,
                run: (action) => runFolderAction(action, node),
              }));
            }}
          />
        </div>

        <ProjectArtNavExternalLibraries
          store={store}
          openFromEvent={openFromEvent}
          addExternalLibrary={addExternalLibrary}
          setStatus={setStatus}
          notify={notify}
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
      </div>
    </aside>
  );
}
