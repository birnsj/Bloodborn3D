// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useCallback, useState } from 'react';
import {
  filterCollectionEligibleIds,
  hasProjectArtItemsDrag,
  readProjectArtItemIds,
} from '../projectArtDrag.js';
import {
  openCollection,
  projectArtCreateCollection,
  projectArtDeleteCollection,
  projectArtUpdateCollection,
} from '../projectArtStore.js';

export function useProjectArtCollections({
  store,
  selectedItems,
  confirm,
  prompt,
  notify,
  setStatus,
}) {
  const [collectionDropTarget, setCollectionDropTarget] = useState(null);

  const resolveCollectionEligibleFromItems = useCallback((items) => {
    const rawIds = (items || []).map((it) => it?.id).filter(Boolean);
    const eligible = filterCollectionEligibleIds(rawIds, store.library.items || []);
    if (!rawIds.length) return [];
    if (!eligible.length) {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return [];
    }
    if (eligible.length < rawIds.length) {
      notify('Skipped read-only / Drive items — only local Project Art images can join collections');
    }
    return eligible;
  }, [notify, store.library.items]);

  const resolveDroppedArtIds = useCallback((dataTransfer) => {
    const rawIds = readProjectArtItemIds(dataTransfer);
    const eligible = filterCollectionEligibleIds(rawIds, store.library.items || []);
    if (!rawIds.length) return [];
    if (!eligible.length) {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return [];
    }
    if (eligible.length < rawIds.length) {
      notify('Skipped read-only / Drive items — only local Project Art images can join collections');
    }
    return eligible;
  }, [notify, store.library.items]);

  const runCollectionAction = useCallback(async (action, col) => {
    if (!col) return;
    try {
      if (action === 'open') {
        openCollection(col.id);
        return;
      }
      if (action === 'rename') {
        const name = await prompt('Rename collection', {
          title: 'Rename Collection',
          initialValue: col.name,
        });
        if (!name || name === col.name) return;
        await projectArtUpdateCollection({ id: col.id, patch: { name } });
        setStatus(`Renamed collection to “${name}”`);
        return;
      }
      if (action === 'add-selection') {
        const ids = resolveCollectionEligibleFromItems(selectedItems);
        if (!ids.length) return;
        const merged = [...new Set([...(col.itemIds || []), ...ids])];
        await projectArtUpdateCollection({ id: col.id, patch: { itemIds: merged } });
        setStatus(`Added ${ids.length} item(s) to “${col.name}”`);
        return;
      }
      if (action === 'delete') {
        const ok = await confirm(`Delete collection “${col.name}”?`, {
          title: 'Delete collection',
          confirmLabel: 'Delete',
          tone: 'warning',
        });
        if (!ok) return;
        await projectArtDeleteCollection({ id: col.id });
        setStatus(`Deleted collection “${col.name}”`);
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, prompt, notify, setStatus, selectedItems, resolveCollectionEligibleFromItems]);

  const onCollectionDragOver = useCallback((event, targetKey) => {
    if (!hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setCollectionDropTarget(targetKey);
  }, []);

  const onCollectionDragLeave = useCallback((event, targetKey) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setCollectionDropTarget((cur) => (cur === targetKey ? null : cur));
  }, []);

  const onDropOnCollection = useCallback(async (event, col) => {
    event.preventDefault();
    setCollectionDropTarget(null);
    if (!col) return;
    const ids = resolveDroppedArtIds(event.dataTransfer);
    if (!ids.length) return;
    try {
      const merged = [...new Set([...(col.itemIds || []), ...ids])];
      await projectArtUpdateCollection({ id: col.id, patch: { itemIds: merged } });
      setStatus(`Added ${ids.length} item(s) to “${col.name}”`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, resolveDroppedArtIds, setStatus]);

  const onDropOnNewCollection = useCallback(async (event) => {
    event.preventDefault();
    setCollectionDropTarget(null);
    const ids = resolveDroppedArtIds(event.dataTransfer);
    if (!ids.length) return;
    const name = await prompt('Collection name', {
      title: 'New Collection',
      initialValue: 'New Collection',
    });
    if (!name) return;
    try {
      const res = await projectArtCreateCollection({ name, itemIds: ids });
      if (res.id) openCollection(res.id);
      setStatus(`Created collection “${name}” with ${ids.length} item(s)`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, prompt, resolveDroppedArtIds, setStatus]);

  const createNewCollection = useCallback(async () => {
    const itemIds = selectedItems.length
      ? resolveCollectionEligibleFromItems(selectedItems)
      : [];
    if (selectedItems.length && !itemIds.length) return;
    const name = await prompt('Collection name', {
      title: 'New Collection',
      initialValue: 'New Collection',
    });
    if (!name) return;
    try {
      const res = await projectArtCreateCollection({ name, itemIds });
      if (res.id) openCollection(res.id);
      setStatus(
        itemIds.length
          ? `Created collection “${name}” with ${itemIds.length} item(s)`
          : `Created collection “${name}”`,
      );
    } catch (err) {
      notify(err.message);
    }
  }, [prompt, selectedItems, resolveCollectionEligibleFromItems, setStatus, notify]);

  return {
    collectionDropTarget,
    setCollectionDropTarget,
    resolveCollectionEligibleFromItems,
    runCollectionAction,
    onCollectionDragOver,
    onCollectionDragLeave,
    onDropOnCollection,
    onDropOnNewCollection,
    createNewCollection,
  };
}
