/**
 * Tools → Package Game: save unsaved content, pick a folder, then run the existing packager.
 */
import { pickFsPath } from '../../io/fsBrowserPick.js';
import { runPackageGame } from '../../io/packageGameClient.js';
import { listDirtySaveAllModules } from '../saveAllRegistry.js';
import { listDirtyAssetGuards } from '../persistence/assetCloseGuard.js';
import { hasUnsavedProbeWork } from '../persistence/unsavedWork.js';
import { flushDiskSaves } from '../persistence/diskSaveQueue.js';

let packagingInFlight = false;

export function isPackageGameRunning() {
  return packagingInFlight;
}

export function hasUnsavedPackageContent({
  isDirty,
  listDirty = listDirtySaveAllModules,
  listEditors = listDirtyAssetGuards,
  hasOtherUnsaved = hasUnsavedProbeWork,
} = {}) {
  if (typeof isDirty === 'function' ? isDirty() : !!isDirty) return true;
  return listDirty().length > 0 || listEditors().length > 0 || hasOtherUnsaved();
}

/** Saved drafts report clean only after React has re-rendered. */
const settleEditors = () => new Promise((resolve) => { setTimeout(resolve, 50); });

/**
 * @returns {Promise<boolean>} true when content is saved and packaging may continue
 */
export async function ensureSavedForPackage({
  isDirty,
  saveAll,
  confirm,
  alert,
  listDirty = listDirtySaveAllModules,
  listEditors = listDirtyAssetGuards,
  hasOtherUnsaved = hasUnsavedProbeWork,
  flush = flushDiskSaves,
  settle = settleEditors,
} = {}) {
  // Checklist and note saves still waiting on their delay are simply written now.
  await flush();
  const pending = { isDirty, listDirty, listEditors, hasOtherUnsaved };
  if (!hasUnsavedPackageContent(pending)) return true;
  const save = await confirm?.(
    'Unsaved work must be saved before packaging. Save now?',
    { title: 'Unsaved Changes', confirmLabel: 'Save', cancelLabel: 'Cancel', tone: 'warning' },
  );
  if (!save) return false;
  const result = await saveAll?.();
  if (result?.errors?.length) {
    await alert?.(
      `Save failed: ${result.errors.map((e) => `${e.label} (${e.error})`).join('; ')}`,
      { title: 'Package Game', tone: 'warning' },
    );
    return false;
  }
  await settle();
  const open = [...new Set([...listDirty(), ...listEditors()].map((item) => item.label || item.id))];
  if (open.length || hasOtherUnsaved()) {
    await alert?.(
      open.length
        ? `Packaging stopped because unsaved work is still open: ${open.join(', ')}.`
        : 'Packaging stopped because unsaved work is still open.',
      { title: 'Package Game', tone: 'warning' },
    );
    return false;
  }
  return true;
}

/**
 * @param {{
 *   isPlay?: boolean,
 *   isDirty?: boolean|(() => boolean),
 *   saveAll?: Function,
 *   confirm?: Function,
 *   alert?: Function,
 *   notify?: Function,
 *   pickFolder?: Function,
 *   runPackage?: Function,
 *   onUi?: (state: object|null) => void,
 * }} opts
 */
export async function packageGameFromEditor({
  isPlay = false,
  isDirty = false,
  saveAll,
  confirm,
  alert,
  notify,
  pickFolder = pickFsPath,
  runPackage = runPackageGame,
  onUi,
} = {}) {
  if (isPlay) {
    await alert?.('Stop Play before packaging.', { title: 'Package Game', tone: 'warning' });
    return { ok: false, cancelled: true };
  }
  if (packagingInFlight) {
    await alert?.('A package is already being built.', { title: 'Package Game', tone: 'warning' });
    return { ok: false, busy: true };
  }

  packagingInFlight = true;
  try {
    const saved = await ensureSavedForPackage({ isDirty, saveAll, confirm, alert });
    if (!saved) return { ok: false, cancelled: true };

    const picked = await pickFolder({
      mode: 'folder',
      title: 'Choose where to write the game',
      confirmLabel: 'Package Here',
    });
    if (picked?.cancelled || !picked?.path) return { ok: false, cancelled: true };

    onUi?.({
      open: true,
      state: 'running',
      stage: 'building',
      message: 'Building the player…',
      percent: 25,
      outDir: picked.path,
    });
    notify?.('Package Game · building…', { dialog: false });

    const status = await runPackage(picked.path, {
      onProgress: (next) => {
        onUi?.({
          open: true,
          state: next.state === 'ok' ? 'ok' : next.state === 'error' ? 'error' : 'running',
          stage: next.stage || null,
          message: next.message || 'Packaging…',
          percent: Number.isFinite(next.percent) ? next.percent : null,
          outDir: next.outDir || picked.path,
        });
        if (next.message) notify?.(`Package Game · ${next.message}`, { dialog: false });
      },
    });

    const out = status.result?.out || status.outDir || picked.path;
    onUi?.({
      open: true,
      state: 'ok',
      stage: 'done',
      message: 'The game package is ready.',
      percent: 100,
      outDir: out,
    });
    notify?.(`Package Game · ${out}`, { dialog: false });
    return { ok: true, outDir: out };
  } catch (err) {
    const message = err?.message || String(err);
    onUi?.({
      open: true,
      state: 'error',
      stage: err?.payload?.stage || null,
      message,
      percent: Number.isFinite(err?.payload?.percent) ? err.payload.percent : null,
      outDir: err?.payload?.outDir || null,
    });
    notify?.(`Package Game failed · ${message}`, { dialog: false });
    if (!onUi) await alert?.(message, { title: 'Package Game failed', tone: 'warning' });
    return { ok: false, error: message };
  } finally {
    packagingInFlight = false;
  }
}
