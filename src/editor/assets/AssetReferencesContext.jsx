import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { fetchAssetReferenceGraph } from '../../io/assetReferencesClient.js';
import {
  createDependencyIndex,
  describeDeleteImpact,
  withDocumentOverride,
} from '../../assets/assetDependencies.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { FindReferencesDialog } from './FindReferencesDialog.jsx';
import { AssetReferencesContext } from './useAssetReferences.js';

/**
 * One place that answers "what uses this?" for every asset type. The dependency graph is rebuilt from
 * disk each time it is asked for (`/api/asset-references`), never cached, so it is correct after
 * save, rename, duplicate, move, delete and project switch. When the open level has unsaved changes
 * its live content replaces the saved copy, so the answer matches what the editor shows.
 */
export function AssetReferencesProvider({ children }) {
  const { world, levelName, isDirty, levelSession } = useEditor();
  const { registry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const [dialog, setDialog] = useState(null);
  const requestRef = useRef(0);

  // Read at call time so the provider value stays stable while the editor re-renders.
  const liveRef = useRef(null);
  useEffect(() => {
    liveRef.current = { world, levelName, isDirty, levelSession, registry };
  });

  const loadIndex = useCallback(async () => {
    let graph = await fetchAssetReferenceGraph();
    let liveLevel = null;
    const live = liveRef.current;
    if (live.isDirty && live.world && live.levelSession?.kind !== 'tutorial' && !live.levelSession?.readOnlyDisk) {
      const file = String(live.levelName || '').toLowerCase();
      const asset = (live.registry?.assets || []).find(
        (a) => a.kind === 'level' && String(a.meta?.levelFile || '').toLowerCase() === file,
      );
      if (asset) {
        graph = withDocumentOverride(graph, {
          ownerId: asset.id, ownerKind: 'level', json: serializeLevel(live.world),
        });
        liveLevel = asset.name || asset.id;
      }
    }
    return { index: createDependencyIndex(graph), liveLevel };
  }, []);

  const findReferences = useCallback(async (assetId) => {
    const token = ++requestRef.current;
    setDialog({ assetId, status: 'loading' });
    try {
      const { index, liveLevel } = await loadIndex();
      if (requestRef.current !== token) return;
      setDialog({ assetId, status: 'ready', index, liveLevel });
    } catch (err) {
      if (requestRef.current !== token) return;
      setDialog({ assetId, status: 'error', error: err?.message || 'Could not load references' });
    }
  }, [loadIndex]);

  const closeDialog = useCallback(() => {
    requestRef.current += 1;
    setDialog(null);
  }, []);

  /** The shared "Find References…" context-menu entry. */
  const referencesMenuItem = useCallback((assetId, { disabled = false } = {}) => ({
    id: 'find-references',
    label: 'Find References…',
    disabled,
    onSelect: () => { void findReferences(assetId); },
  }), [findReferences]);

  /**
   * Confirmation before deleting `ids`. Shows what still uses them (outside the deleted set) in the
   * same dialog. If the references cannot be read the plain confirmation is shown: a missing dev API
   * never blocks a deliberate delete.
   * @returns {Promise<boolean>}
   */
  const confirmDelete = useCallback(async (ids, {
    message, title, confirmLabel = 'Delete', tone = 'warning',
  }) => {
    let warning = '';
    try {
      const { index } = await loadIndex();
      warning = describeDeleteImpact(index.deleteImpact(ids));
    } catch {
      warning = '';
    }
    const body = warning
      ? `${message}\n\nStill in use:\n${warning}\n\nThose places will lose the reference.`
      : message;
    return confirm(body, { title, confirmLabel, tone });
  }, [confirm, loadIndex]);

  const value = useMemo(
    () => ({ findReferences, referencesMenuItem, confirmDelete }),
    [findReferences, referencesMenuItem, confirmDelete],
  );

  return (
    <AssetReferencesContext.Provider value={value}>
      {children}
      {dialog ? (
        <FindReferencesDialog
          state={dialog}
          onClose={closeDialog}
          onRefresh={() => findReferences(dialog.assetId)}
        />
      ) : null}
    </AssetReferencesContext.Provider>
  );
}