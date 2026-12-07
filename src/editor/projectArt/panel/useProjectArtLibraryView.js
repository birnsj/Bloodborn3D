// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useMemo } from 'react';
import {
  getLibraryTagCounts,
  getVisibleEntries,
} from '../projectArtStore.js';

export function useProjectArtLibraryView({
  store,
}) {
  const entries = useMemo(() => getVisibleEntries(), [store]);

  const libraryCollections = store.library.collections;
  const collections = useMemo(() => libraryCollections || [], [libraryCollections]);

  const tagCounts = useMemo(() => getLibraryTagCounts(), [store.library]);

  const itemCount = useMemo(
    () => entries.filter((e) => e.type === 'file').length,
    [entries],
  );

  const activeExternalLib = useMemo(
    () => (store.externalLibraries || []).find((l) => l.id === store.activeExternalLibraryId) || null,
    [store.externalLibraries, store.activeExternalLibraryId],
  );

  const breadcrumb = useMemo(() => {
    if (store.viewMode === 'favorites') return [{ label: 'Favorites', path: null }];
    if (store.viewMode === 'all') return [{ label: 'All Assets', path: null }];
    if (store.viewMode === 'recent') return [{ label: 'Recent', path: null }];
    if (store.viewMode === 'tag') {
      return [{ label: `Tag: ${store.tagFilter || '…'}`, path: null }];
    }
    if (store.viewMode === 'collection') {
      const col = collections.find((c) => c.id === store.activeCollectionId);
      return [{ label: col?.name || 'Collection', path: null }];
    }
    if (store.librarySource === 'gdrive' && activeExternalLib) {
      const parts = String(store.currentFolder || '').split('/').filter(Boolean);
      const crumbs = [{ label: activeExternalLib.name || 'Google Drive', path: '' }];
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        crumbs.push({ label: part, path: acc });
      }
      return crumbs;
    }
    const parts = String(store.currentFolder || '').split('/').filter(Boolean);
    const crumbs = [{ label: 'Project Art', path: '' }];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }, [
    store.viewMode, store.currentFolder, store.activeCollectionId, store.tagFilter,
    store.librarySource, collections, activeExternalLib,
  ]);

  return {
    entries,
    collections,
    tagCounts,
    itemCount,
    breadcrumb,
  };
}
