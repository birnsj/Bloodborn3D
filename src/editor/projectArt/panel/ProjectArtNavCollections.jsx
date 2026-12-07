import { tutorialProps } from '../../../ui/hoverHelp/helpProps.js';
import {
  buildCollectionMenuItems,
  buildCollectionsHeaderMenuItems,
} from '../projectArtMenus.js';
import { openCollection } from '../projectArtStore.js';

export function ProjectArtNavCollections({
  store,
  collections,
  selectedItems,
  openFromEvent,
  collectionDropTarget,
  createNewCollection,
  runCollectionAction,
  onCollectionDragOver,
  onCollectionDragLeave,
  onDropOnNewCollection,
  onDropOnCollection,
}) {
  return (
    <div className="bb-project-art__nav-section" {...tutorialProps('projectArt.nav.collections')}>
      <div className="bb-project-art__collections">
      <div
        className="bb-project-art__collections-head"
        onContextMenu={(event) => {
          if (event.target.closest('button')) return;
          openFromEvent(event, buildCollectionsHeaderMenuItems({
            run: (action) => {
              if (action === 'new') createNewCollection();
            },
          }));
        }}
      >
        <span className="bb-project-art__nav-section-title">Collections</span>
        <button
          type="button"
          className={`bb-btn bb-btn--ghost bb-project-art__collection-new${
            collectionDropTarget === 'new' ? ' is-drop-target' : ''
          }`}
          title="New collection — or drop images here"
          onClick={() => createNewCollection()}
          onDragOver={(e) => onCollectionDragOver(e, 'new')}
          onDragLeave={(e) => onCollectionDragLeave(e, 'new')}
          onDrop={onDropOnNewCollection}
        >
          New
        </button>
      </div>
      <ul className="bb-project-art__collection-list">
        {collections.map((col) => (
          <li key={col.id}>
            <button
              type="button"
              className={`bb-project-art__collection${
                store.viewMode === 'collection' && store.activeCollectionId === col.id
                  ? ' is-active'
                  : ''
              }${collectionDropTarget === col.id ? ' is-drop-target' : ''}`}
              title="Open — or drop images to add"
              onClick={() => openCollection(col.id)}
              onContextMenu={(event) => {
                openFromEvent(event, buildCollectionMenuItems({
                  col,
                  hasSelection: selectedItems.length > 0,
                  run: (action) => runCollectionAction(action, col),
                }));
              }}
              onDragOver={(e) => onCollectionDragOver(e, col.id)}
              onDragLeave={(e) => onCollectionDragLeave(e, col.id)}
              onDrop={(e) => onDropOnCollection(e, col)}
            >
              <span>{col.name}</span>
              <span className="bb-muted">{(col.itemIds || []).length}</span>
            </button>
            {store.activeCollectionId === col.id && store.viewMode === 'collection' && (
              <div className="bb-project-art__collection-tools">
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  onClick={async () => {
                    await runCollectionAction('delete', col);
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      </div>
    </div>
  );
}
