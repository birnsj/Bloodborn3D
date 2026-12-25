import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  getAiAssetsUiState,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import { useProjectArtCollections } from './panel/useProjectArtCollections.js';
import { useProjectArtItemActions } from './panel/useProjectArtItemActions.js';
import {
  canHandoffProjectArtFloatItem,
  resolveProjectArtFloatHandoffItem,
} from './projectArtFloatHandoff.js';
import { buildImageMenuItems } from './projectArtMenus.js';
import {
  getProjectArtState,
  subscribeProjectArt,
} from './projectArtStore.js';
import {
  openProjectArtPreviewImageMenu,
  projectArtRegionToolActive,
} from './projectArtPreviewImageMenu.js';

/**
 * Right-click image menu for the shell-mounted Project Art floating preview.
 * Works in every workspace, including Level Editor, where the library panel is closed.
 */
export function useProjectArtFloatImageMenu({
  item,
  regionMode = false,
  editMode = false,
  drawing = false,
} = {}) {
  const { confirm, prompt } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { notify, setStatus } = useAssetBrowser();
  const [store, setStore] = useState(() => getProjectArtState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());

  useEffect(() => subscribeProjectArt(setStore), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);

  const liveItem = resolveProjectArtFloatHandoffItem(item);
  const selectedItems = useMemo(
    () => (liveItem ? [liveItem] : []),
    [liveItem],
  );
  const collections = store.library?.collections || [];
  const { resolveCollectionEligibleFromItems } = useProjectArtCollections({
    store,
    selectedItems,
    confirm,
    prompt,
    notify,
    setStatus,
  });
  const { runItemAction } = useProjectArtItemActions({
    store,
    aiUi,
    selectedItems,
    primary: liveItem,
    collections,
    confirm,
    prompt,
    notify,
    setStatus,
    openFromEvent,
    runFolderAction: async () => {},
    resolveCollectionEligibleFromItems,
  });

  return useCallback((event) => {
    const target = resolveProjectArtFloatHandoffItem(item);
    const items = canHandoffProjectArtFloatItem(target)
      ? buildImageMenuItems({
        item: target,
        multiCount: 1,
        collections: store.library?.collections || [],
        run: (action, extra) => runItemAction(action, target, extra),
      })
      : null;
    openProjectArtPreviewImageMenu(event, {
      regionToolActive: projectArtRegionToolActive({ regionMode, editMode, drawing }),
      openFromEvent,
      items,
    });
  }, [
    item,
    regionMode,
    editMode,
    drawing,
    openFromEvent,
    runItemAction,
    store.library?.collections,
  ]);
}
