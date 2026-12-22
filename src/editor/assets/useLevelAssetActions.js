import { useCallback } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useAssetReferences } from './useAssetReferences.js';
import { deleteLevelFile, renameLevelFile } from '../../io/levelFileApi.js';
import { flushLevelChecklists, forgetLevelChecklist } from '../checklists/levelChecklistApi.js';
import { isProtectedLevelName, renamedLevelFile } from '../../assets/levelAssets.js';

/** Level asset entries keep their file (relative to Levels/) in `meta.levelFile`. */
export function levelFileOfAsset(asset) {
  return String(asset?.meta?.levelFile || '');
}

export function isLevelAsset(asset) {
  return asset?.kind === 'level' || asset?.type === 'level';
}

/**
 * Context-menu items for a level in the Content Browser.
 * Pure: all side effects arrive through `actions` so the rules are unit-testable.
 */
export function levelAssetMenuItems({ asset, currentLevel = '', isPlay = false, actions }) {
  const file = levelFileOfAsset(asset);
  const protectedLevel = isProtectedLevelName(file);
  const isCurrent = file.toLowerCase() === String(currentLevel || '').toLowerCase();
  const playReason = isPlay ? 'Unavailable during Play mode' : null;
  const openReason = playReason
    || (protectedLevel ? 'Academy starter: open it from the Academy' : null);
  const editReason = playReason
    || (protectedLevel ? 'Academy starter levels are protected' : null)
    || (isCurrent ? 'Open another level first' : null);
  const withReason = (label, reason) => (reason ? `${label} (${reason})` : label);
  return [
    {
      id: 'open-level',
      label: withReason('Open Level', openReason),
      disabled: Boolean(openReason) || !file,
      onSelect: () => actions.open(asset),
    },
    {
      id: 'rename-level',
      label: withReason('Rename Level…', editReason),
      disabled: Boolean(editReason) || !file,
      onSelect: () => actions.rename(asset),
    },
    {
      id: 'delete-level',
      label: withReason('Delete Level…', editReason),
      danger: true,
      disabled: Boolean(editReason) || !file,
      onSelect: () => actions.remove(asset),
    },
  ];
}

/** Content Browser actions for level assets: open (existing unsaved-changes flow), rename, delete. */
export function useLevelAssetActions() {
  const { loadLevel, levelName, refreshLevels, mode } = useEditor();
  const { refreshRegistry, notify } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  const { confirmDelete } = useAssetReferences();

  const open = useCallback(async (asset) => {
    const file = levelFileOfAsset(asset);
    if (!file || isProtectedLevelName(file)) return;
    await loadLevel(file);
  }, [loadLevel]);

  const rename = useCallback(async (asset) => {
    const file = levelFileOfAsset(asset);
    if (!file) return;
    const current = file.split('/').pop().replace(/\.json$/i, '');
    const next = await prompt('New level name:', {
      title: 'Rename Level',
      initialValue: current,
    });
    if (next == null) return;
    const target = renamedLevelFile(file, next);
    if (!target || next.includes('/') || next.includes('\\')) {
      notify?.('Enter a file name only (no folders).', { dialog: true });
      return;
    }
    if (target === file) return;
    try {
      // Pending task writes go out under the old name first; the server then moves the sidecar.
      if (!(await flushLevelChecklists())) {
        throw new Error('Level tasks are not saved to disk yet. Rename again once they are.');
      }
      await renameLevelFile(file, next.trim());
      forgetLevelChecklist(file);
      await Promise.all([refreshLevels?.(), refreshRegistry?.()]);
      notify?.(`Renamed ${file} to ${target}`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not rename level', { dialog: true });
    }
  }, [prompt, notify, refreshLevels, refreshRegistry]);

  const remove = useCallback(async (asset) => {
    const file = levelFileOfAsset(asset);
    if (!file) return;
    // Also lists what still uses the level (Game Settings Starting Map, other levels' links).
    const ok = await confirmDelete([asset.id], {
      message: `Delete level “${file}” from disk? This cannot be undone from the editor.`,
      title: 'Delete Level',
    });
    if (!ok) return;
    try {
      await flushLevelChecklists();
      await deleteLevelFile(file);
      forgetLevelChecklist(file);
      await Promise.all([refreshLevels?.(), refreshRegistry?.()]);
      notify?.(`Deleted ${file}`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not delete level', { dialog: true });
    }
  }, [confirmDelete, notify, refreshLevels, refreshRegistry]);

  const menuItems = useCallback(
    (asset) => levelAssetMenuItems({
      asset,
      currentLevel: levelName,
      isPlay: mode === 'play',
      actions: { open, rename, remove },
    }),
    [levelName, mode, open, rename, remove],
  );

  return { open, rename, remove, menuItems };
}
