/** Context-menu item builders for Project Art Library. */
import { NAVIGATE_TO_ASSET_FOLDER_LABEL } from '../assets/revealAssetFolder.js';
import { EDIT_IMAGE_LABEL, editImage, imageSourceFromProjectArt } from '../imageEdit/imageEditLaunch.js';
import { projectArtFullImageUrl } from './projectArtStore.js';

export function buildFolderMenuItems({ node, isRoot = false, readOnly = false, run }) {
  const items = [
    { id: 'open', label: 'Open', onSelect: () => run('open') },
  ];
  if (readOnly) {
    items.push(
      { id: 'sep-sys', separator: true },
      { id: 'refresh', label: 'Refresh', onSelect: () => run('refresh') },
    );
    return items;
  }
  items.push({ id: 'new', label: 'New Folder', onSelect: () => run('new') });
  if (!isRoot && node?.path) {
    items.push(
      { id: 'sep-edit', separator: true },
      { id: 'rename', label: 'Rename', onSelect: () => run('rename') },
      { id: 'move', label: 'Move Folder…', onSelect: () => run('move') },
      { id: 'copy', label: 'Copy Folder…', onSelect: () => run('copy') },
      { id: 'delete', label: 'Delete', danger: true, onSelect: () => run('delete') },
    );
  }
  items.push(
    { id: 'sep-sys', separator: true },
    { id: 'explorer', label: 'Open in Explorer', onSelect: () => run('explorer') },
    { id: 'refresh', label: 'Refresh', onSelect: () => run('refresh') },
  );
  return items;
}

export function buildCollectionMenuItems({ hasSelection = false, run }) {
  return [
    { id: 'open', label: 'Open', onSelect: () => run('open') },
    { id: 'rename', label: 'Rename', onSelect: () => run('rename') },
    {
      id: 'add-selection',
      label: 'Add Selection',
      disabled: !hasSelection,
      onSelect: () => run('add-selection'),
    },
    { id: 'sep', separator: true },
    {
      id: 'delete',
      label: 'Delete',
      danger: true,
      onSelect: () => run('delete'),
    },
  ];
}

export function buildProjectLibraryHeaderMenuItems({ run }) {
  return [
    { id: 'all', label: 'All Assets', onSelect: () => run('all') },
    { id: 'recent', label: 'Recent', onSelect: () => run('recent') },
    { id: 'favorites', label: 'Favorites', onSelect: () => run('favorites') },
  ];
}

export function buildCollectionsHeaderMenuItems({ run }) {
  return [
    { id: 'new', label: 'New Collection…', onSelect: () => run('new') },
  ];
}

export function buildExternalLibrariesHeaderMenuItems({
  authenticated = false,
  // configured retained for callers; Log in is always offered when signed out.
  configured: _configured = false,
  run,
}) {
  const items = [
    { id: 'add', label: 'Add Google Drive Folder…', onSelect: () => run('add') },
    { id: 'refresh', label: 'Refresh', onSelect: () => run('refresh') },
  ];
  if (!authenticated) {
    items.push({ id: 'connect', label: 'Log in with Google', onSelect: () => run('connect') });
  }
  if (authenticated) {
    items.push({
      id: 'disconnect',
      label: 'Log out of Google',
      onSelect: () => run('disconnect'),
    });
  }
  return items;
}

export function buildImageMenuItems({ item, multiCount = 1, collections = [], run }) {
  const deleteLabel = multiCount > 1 ? `Delete ${multiCount} Images` : 'Delete';
  const addLabel = multiCount > 1 ? `Use ${multiCount} as References` : 'Use as Reference';
  const readOnly = item?.source === 'gdrive' || item?.readOnly;
  const collectionSubmenu = [
    ...(collections || []).map((col) => ({
      id: `add-col-${col.id}`,
      label: col.name,
      onSelect: () => run('add-to-collection', col.id),
    })),
    collections?.length ? { id: 'sep-new-col', separator: true } : null,
    {
      id: 'new-collection',
      label: 'New Collection…',
      onSelect: () => run('new-collection'),
    },
  ].filter(Boolean);

  // Most common gallery / preview-pane actions first.
  const items = [
    {
      id: 'open-preview',
      label: 'Open Preview',
      disabled: multiCount > 1,
      onSelect: () => run('open-preview'),
    },
    {
      id: 'edit-image',
      label: EDIT_IMAGE_LABEL,
      disabled: multiCount > 1 || !item,
      onSelect: () => { editImage(imageSourceFromProjectArt(item, projectArtFullImageUrl(item))); },
    },
    {
      id: 'navigate-folder',
      label: NAVIGATE_TO_ASSET_FOLDER_LABEL,
      // Google Drive images live in an external library, not a Project Art folder.
      disabled: multiCount > 1 || Boolean(readOnly),
      onSelect: () => run('navigate-folder'),
    },
    { id: 'sep-common', separator: true },
    { id: 'add-refs', label: addLabel, onSelect: () => run('add-refs') },
    { id: 'send-generation', label: 'Send to Generation', onSelect: () => run('send-generation') },
    {
      id: 'send-whiteboard',
      label: 'Send to Whiteboard',
      onSelect: () => run('send-whiteboard'),
    },
    {
      id: 'send-meshy',
      label: 'Send to Meshy',
      disabled: multiCount > 1,
      onSelect: () => run('send-meshy'),
    },
    {
      id: 'send-tripo',
      label: 'Send to Tripo',
      disabled: multiCount > 1,
      onSelect: () => run('send-tripo'),
    },
  ];
  if (readOnly) {
    items.push(
      { id: 'sep-ext', separator: true },
      {
        id: 'copy-to-project-art',
        label: multiCount > 1
          ? `Copy ${multiCount} to Project Art…`
          : 'Copy to Project Art Library…',
        onSelect: () => run('copy-to-project-art'),
      },
      {
        id: 'open-drive',
        label: 'Open in Google Drive',
        disabled: multiCount > 1 || !item?.provenance?.webViewLink,
        onSelect: () => {
          const href = item?.provenance?.webViewLink;
          if (href) window.open(href, '_blank', 'noopener,noreferrer');
        },
      },
    );
    return items;
  }
  items.push(
    {
      id: 'favorite',
      label: item?.favorite ? 'Remove Favorite' : 'Add to Favorites',
      onSelect: () => run('favorite'),
    },
    { id: 'sep-org', separator: true },
    {
      id: 'collections',
      label: 'Add to Collection',
      submenu: collectionSubmenu,
    },
    { id: 'move', label: 'Move to Folder…', onSelect: () => run('move') },
    { id: 'copy', label: 'Copy to Folder…', onSelect: () => run('copy') },
    { id: 'sep-edit', separator: true },
    { id: 'rename', label: 'Rename', disabled: multiCount > 1, onSelect: () => run('rename') },
    { id: 'delete', label: deleteLabel, danger: true, onSelect: () => run('delete') },
    { id: 'sep-sys', separator: true },
    { id: 'explorer', label: 'Open in Explorer', onSelect: () => run('explorer') },
  );
  return items;
}

export function buildTrayThumbMenuItems({ run }) {
  return [
    { id: 'open', label: 'Open in Library', onSelect: () => run('open') },
    {
      id: 'send-whiteboard',
      label: 'Send to Whiteboard',
      onSelect: () => run('send-whiteboard'),
    },
    { id: 'remove', label: 'Remove', onSelect: () => run('remove') },
  ];
}

export function buildTrayBackgroundMenuItems({ hasRefs = false, hasSelection = false, run }) {
  return [
    {
      id: 'add-selection',
      label: 'Add Selection',
      disabled: !hasSelection,
      onSelect: () => run('add-selection'),
    },
    {
      id: 'save-set',
      label: 'Save Reference Set',
      disabled: !hasRefs,
      onSelect: () => run('save-set'),
    },
    {
      id: 'clear',
      label: 'Clear All',
      disabled: !hasRefs,
      danger: true,
      onSelect: () => run('clear'),
    },
  ];
}

export function buildGalleryBackgroundMenuItems({ hasFolder, run }) {
  return [
    { id: 'new', label: 'New Folder', onSelect: () => run('new') },
    {
      id: 'import',
      label: 'Import Images…',
      disabled: !hasFolder,
      onSelect: () => run('import'),
    },
    { id: 'sep', separator: true },
    { id: 'refresh', label: 'Refresh', onSelect: () => run('refresh') },
    { id: 'explorer', label: 'Open in Explorer', onSelect: () => run('explorer') },
  ];
}
