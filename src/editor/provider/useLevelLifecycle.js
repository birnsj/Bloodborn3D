// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
import { useCallback, useEffect } from 'react';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';
import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { LEVELS_FOLDER_SOURCE } from './levelSources.js';
import { levelFingerprint } from '../dirtyTracking.js';
import { copyLevelChecklist, resetLevelChecklist } from '../checklists/levelChecklistApi.js';
import { runSaveAll } from '../saveAllRegistry.js';
import { createNewMapLevelData, normalizeLevelFileName } from '../newMapFactory.js';
import { confirmReplaceLevel } from '../confirmReplaceLevel.js';
import { rememberRecentLevel } from '../recentLevels.js';
import { pickSaveLevelFile } from '../../io/levelFileApi.js';
import { DEFAULT_GRID_EDITOR_UNITS, GRID_INCREMENTS } from '../../core/units.js';
import { emptyGeometrySelection } from '../geometryEditing/geometrySelection.js';
import { levelPublicUrlCandidates } from '../../assets/levelRoots.js';

/** File name without folder or extension, for a level's display name. */
const baseLevelName = (name) => name.split('/').pop().replace(/\.json$/i, '');

async function fetchTutorialStarterJson(starterPath) {
  // Static public path (supports tutorials/ under Engine or legacy Levels); not the file API.
  const urls = levelPublicUrlCandidates(starterPath);
  let lastStatus = 0;
  for (const url of urls) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    lastStatus = res.status;
  }
  throw new Error(`Failed to load tutorial starter: ${starterPath} (${lastStatus || 'missing'})`);
}

export function useLevelLifecycle({
  bump,
  dialogs,
  geometrySelectionRef,
  gridRef,
  gridSnapRef,
  historyRef,
  levelName,
  levelNameRef,
  levelSession,
  /** Load/save target; tests inject their own source. */
  levelSourceRef,
  notify,
  refreshRegistry,
  runtimeRef,
  savedStateRef,
  sessionStackRef,
  setAlignReferenceSurfaceState,
  setDirty,
  setGeometryModeState,
  setGeometrySelectionState,
  setGridSizeState,
  setGridSnapState,
  setLevelName,
  setLevelSession,
  setLevels,
  setMode,
  setSelectedActorIds,
  setSelectedSurfaceState,
  setSelectedSurfacesState,
  setStatus,
  setTool,
  setWorld,
  world,
  worldRef,
}) {
const persistGridPrefs = useCallback((partial) => {
    // Keep Editor Settings in sync when grid is changed from the toolbar / View menu.
    window.dispatchEvent(new CustomEvent('bb:editor-settings-patch', { detail: partial }));
  }, []);

  const setGridSize = useCallback((value) => {
    const next = Number(value);
    const size = GRID_INCREMENTS.includes(next) ? next : (next || DEFAULT_GRID_EDITOR_UNITS);
    setGridSizeState(size);
    runtimeRef.current?.setGridSize(size);
    persistGridPrefs({ gridSize: size });
  }, [persistGridPrefs]);

  const setGridSnap = useCallback((value) => {
    const next = typeof value === 'function' ? value(gridSnapRef.current) : Boolean(value);
    setGridSnapState(next);
    persistGridPrefs({ gridSnap: next });
  }, [persistGridPrefs]);

  /**
   * Replace the authored world. `savedFingerprint` overrides the clean baseline
   * (used when restoring a world that still has unsaved edits).
   */
  const applyLevelData = useCallback((data, {
    fileName = null,
    session = null,
    statusMessage = null,
    savedFingerprint,
  } = {}) => {
    const resolved = (data && typeof data.addActor === 'function')
      ? data
      : deserializeLevel(data);

    historyRef.current.clear();
    const currentFingerprint = levelFingerprint(resolved);
    const baseline = savedFingerprint !== undefined ? savedFingerprint : currentFingerprint;
    savedStateRef.current.markSaved(baseline);
    setDirty(baseline !== currentFingerprint);
    setWorld(resolved);
    // Keep the ref in sync immediately so callers right after a load see the new world.
    if (worldRef) worldRef.current = resolved;
    if (fileName != null) setLevelName(fileName);
    setSelectedActorIds([]);
    setTool('select');
    // Level load must not keep a stale surface/align/geometry pick from the prior world.
    setSelectedSurfaceState(null);
    setSelectedSurfacesState([]);
    setAlignReferenceSurfaceState(null);
    {
      const empty = emptyGeometrySelection('face');
      setGeometryModeState('face');
      setGeometrySelectionState(empty);
      geometrySelectionRef.current = empty;
    }
    if (session) setLevelSession(session);
    if (runtimeRef.current) {
      if (runtimeRef.current.mode === 'play') {
        runtimeRef.current.stop();
      }
      runtimeRef.current.setWorld(resolved);
      runtimeRef.current.setSelection([]);
      runtimeRef.current.sceneView?.setSurfaceSelection?.(null);
      runtimeRef.current.sceneView?.setAlignReferenceSurface?.(null);
      runtimeRef.current.sceneView?.setGeometrySelection?.(null, resolved);
    }
    if (statusMessage) setStatus(statusMessage);
    bump();
    return resolved;
  }, [bump, setStatus, worldRef]);

  const refreshLevels = useCallback(async () => {
    try {
      const list = await levelSourceRef.current.list();
      setLevels(list);
    } catch (err) {
      notify(`Level list failed: ${err.message}`);
    }
  }, [notify, levelSourceRef]);

  /** Load without any unsaved-changes check. Throws on failure. */
  const loadLevelUnchecked = useCallback(async (name) => {
    setStatus(`Loading ${name}…`);
    // Pull fresh material JSON so disk edits (e.g. Reflective / roughness) apply.
    // The level file can download while that refresh is in flight.
    const refreshPromise = (async () => {
      try { await refreshRegistry?.(); } catch { /* non-fatal */ }
    })();
    const dataPromise = levelSourceRef.current.load(name);
    const [, data] = await Promise.all([refreshPromise, dataPromise]);
    // This level replaces whatever a tutorial was going to hand back.
    sessionStackRef.current = [];
    const world = applyLevelData(data, {
      fileName: name,
      session: {
        kind: 'project',
        readOnlyDisk: false,
        lessonId: null,
        displayName: name,
        onDisk: true,
      },
      statusMessage: `Loaded ${name}`,
    });
    rememberRecentLevel(name);
    return world;
  }, [applyLevelData, setStatus, levelSourceRef, refreshRegistry]);

  /** True when the current world differs from its last loaded/saved state. */
  const isDirtyNow = useCallback(
    () => savedStateRef.current.isDirty(worldRef.current),
    [],
  );

  /** A level with unsaved changes that a running tutorial has set aside. */
  const confirmDropSetAside = useCallback(async (actionLabel) => {
    const frame = sessionStackRef.current.find((item) => item.dirty);
    if (!frame) return true;
    return dialogs.confirm(
      `“${frame.levelName}” had unsaved changes before the tutorial started. ${actionLabel} and discard them?`,
      { title: 'Unsaved Changes', confirmLabel: 'Discard Changes', tone: 'warning' },
    );
  }, [dialogs, sessionStackRef]);

  // Closing the tab or packaging would lose a set-aside level too.
  useEffect(
    () => registerUnsavedProbe(() => sessionStackRef.current.some((frame) => frame.dirty)),
    [sessionStackRef],
  );

  /** Resolves true when it is safe to replace the world (clean, or user agreed). */
  const confirmDiscardChanges = useCallback(async (actionLabel = 'Continue') => {
    if (isDirtyNow()) {
      const ok = await dialogs.confirm(
        `“${levelNameRef.current}” has unsaved changes. ${actionLabel} and discard them?`,
        { title: 'Unsaved Changes', confirmLabel: 'Discard Changes', tone: 'warning' },
      );
      if (!ok) return false;
    }
    return confirmDropSetAside(actionLabel);
  }, [dialogs, isDirtyNow, confirmDropSetAside]);

  /** A project switch leaves nothing for a tutorial to hand back. */
  const forgetTutorialReturn = useCallback(() => {
    sessionStackRef.current = [];
  }, [sessionStackRef]);

  /** User-facing load (menus): confirms before discarding edits, reports errors. */
  const loadLevel = useCallback(async (name) => {
    if (!(await confirmDiscardChanges(`Load ${name}`))) return null;
    try {
      return await loadLevelUnchecked(name);
    } catch (err) {
      notify(`Load failed: ${err.message}`);
      return null;
    }
  }, [confirmDiscardChanges, loadLevelUnchecked, notify]);

  const beginTutorialSession = useCallback(async ({ lessonId, levelData, starterPath }) => {
    if (!lessonId) throw new Error('beginTutorialSession requires lessonId');
    if (runtimeRef.current?.mode === 'play') {
      runtimeRef.current.stop();
      setMode('edit');
    }
    const currentWorld = worldRef.current;
    if (currentWorld) {
      sessionStackRef.current.push({
        snapshot: serializeLevel(currentWorld),
        levelName,
        session: { ...levelSession },
        // Keep the clean baseline so unsaved edits are still "dirty" after restore.
        savedFingerprint: savedStateRef.current.savedFingerprint,
        dirty: isDirtyNow(),
      });
    }
    let data = levelData;
    if (!data && starterPath) {
      data = await fetchTutorialStarterJson(starterPath);
    }
    if (!data) throw new Error('Tutorial starter level data missing');
    return applyLevelData(data, {
      fileName: levelName, // keep project filename for restore; disk writes blocked
      session: {
        kind: 'tutorial',
        readOnlyDisk: true,
        lessonId,
        displayName: starterPath || lessonId,
      },
      statusMessage: `Tutorial: ${lessonId}`,
    });
  }, [applyLevelData, isDirtyNow, levelName, levelSession]);

  const endTutorialSession = useCallback(() => {
    const prev = sessionStackRef.current.pop();
    if (!prev) {
      setLevelSession({
        kind: 'project',
        readOnlyDisk: false,
        lessonId: null,
        displayName: null,
      });
      return null;
    }
    return applyLevelData(prev.snapshot, {
      fileName: prev.levelName,
      session: prev.session || {
        kind: 'project',
        readOnlyDisk: false,
        lessonId: null,
        displayName: prev.levelName,
      },
      statusMessage: `Restored ${prev.levelName}`,
      savedFingerprint: prev.savedFingerprint,
    });
  }, [applyLevelData]);

  /**
   * Restore the original project after nested tutorial begins.
   * Discards intermediate tutorial stack frames without applying them.
   */
  const endAllTutorialSessions = useCallback(() => {
    if (sessionStackRef.current.length === 0) return null;
    while (sessionStackRef.current.length > 1) {
      sessionStackRef.current.pop();
    }
    return endTutorialSession();
  }, [endTutorialSession]);

  const restartTutorialSession = useCallback(async ({ lessonId, levelData, starterPath }) => {
    // Replace current tutorial world without popping the project stack entry.
    if (levelSession.kind !== 'tutorial') {
      return beginTutorialSession({ lessonId, levelData, starterPath });
    }
    let data = levelData;
    if (!data && starterPath) {
      data = await fetchTutorialStarterJson(starterPath);
    }
    return applyLevelData(data, {
      fileName: levelName,
      session: {
        kind: 'tutorial',
        readOnlyDisk: true,
        lessonId: lessonId || levelSession.lessonId,
        displayName: starterPath || levelSession.displayName,
      },
      statusMessage: 'Tutorial restarted',
    });
  }, [applyLevelData, beginTutorialSession, levelName, levelSession]);

  const saveTutorialWorkAs = useCallback(async (fileName) => {
    if (!world) return null;
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return null;
    }
    const name = normalizeLevelFileName(fileName);
    if (!name) return null;
    if (!(await confirmDropSetAside('Save the tutorial work and leave the tutorial'))) return null;
    const data = serializeLevel(world);
    data.name = data.name || baseLevelName(name);
    // Fingerprint what is being written, so edits made during the request stay dirty.
    const writtenFingerprint = levelFingerprint(world);
    try {
      await levelSourceRef.current.save(name, data);
    } catch (err) {
      // A failed write must not clear dirty state or end the tutorial session.
      notify(`Save failed: ${err.message}`);
      return null;
    }
    savedStateRef.current.markSaved(writtenFingerprint);
    setDirty(savedStateRef.current.isDirty(worldRef.current));
    // Exit tutorial into a normal project session targeting the new file.
    sessionStackRef.current = [];
    setLevelSession({
      kind: 'project',
      readOnlyDisk: false,
      lessonId: null,
      displayName: name,
      onDisk: true,
    });
    if (levelSourceRef.current === LEVELS_FOLDER_SOURCE) await copyLevelChecklist(levelNameRef.current, name);
    setLevelName(name);
    notify(`Saved tutorial work as ${name}`);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [world, notify, refreshLevels, refreshRegistry, levelSourceRef, confirmDropSetAside]);

  const writeLevelFile = useCallback(async (fileName) => {
    if (!world) return null;
    const name = normalizeLevelFileName(fileName);
    if (!name) return null;
    const data = serializeLevel(world);
    data.name = data.name || baseLevelName(name);
    const writtenFingerprint = levelFingerprint(world);
    const source = levelSourceRef.current;
    try {
      await source.save(name, data);
    } catch (err) {
      notify(`Save failed: ${err.message}`);
      return null;
    }
    savedStateRef.current.markSaved(writtenFingerprint);
    setDirty(savedStateRef.current.isDirty(worldRef.current));
    if (source === LEVELS_FOLDER_SOURCE) await copyLevelChecklist(levelNameRef.current, name);
    setLevelName(name);
    setLevelSession((session) => ({ ...session, displayName: name, onDisk: true }));
    notify(`Saved ${name}`);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [world, notify, refreshLevels, refreshRegistry, levelSourceRef]);

  /** Resolves to the file name written, or null when nothing was saved. */
  const saveLevelAs = useCallback(async () => {
    if (!world) return;
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return null;
    }
    const suggested = (levelSession.readOnlyDisk || levelSession.kind === 'tutorial')
      ? 'my-tutorial-room.json'
      : (levelName || 'untitled.json');
    let picked;
    try {
      picked = await pickSaveLevelFile({
        title: (levelSession.readOnlyDisk || levelSession.kind === 'tutorial')
          ? 'Save tutorial work as…'
          : 'Save Level As',
        fileName: suggested,
      });
    } catch (err) {
      notify(err.message || 'Save dialog failed');
      return null;
    }
    if (picked?.cancelled || !picked?.name) return null;
    const tutorial = levelSession.readOnlyDisk || levelSession.kind === 'tutorial';
    const openName = !tutorial && levelSession.onDisk ? levelName : null;
    if (!(await confirmReplaceLevel(dialogs.confirm, picked, { openName }))) return null;
    return tutorial ? saveTutorialWorkAs(picked.name) : writeLevelFile(picked.name);
  }, [world, levelName, notify, levelSession, dialogs, saveTutorialWorkAs, writeLevelFile]);

  /** Resolves to the file name written, or null when nothing was saved. */
  const saveLevel = useCallback(async () => {
    if (!world) return null;
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return null;
    }
    if (levelSession.readOnlyDisk || levelSession.kind === 'tutorial') {
      let picked;
      try {
        picked = await pickSaveLevelFile({
          title: 'Save tutorial work as…',
          fileName: 'my-tutorial-room.json',
        });
      } catch (err) {
        notify(err.message || 'Save dialog failed');
        return null;
      }
      if (picked?.cancelled || !picked?.name) return null;
      if (!(await confirmReplaceLevel(dialogs.confirm, picked))) return null;
      return saveTutorialWorkAs(picked.name);
    }
    // Never loaded or saved: the name is only a placeholder and may belong to another level.
    if (!levelSession.onDisk) return saveLevelAs();
    return writeLevelFile(levelName);
  }, [world, levelName, notify, levelSession, dialogs, saveTutorialWorkAs, writeLevelFile, saveLevelAs]);

  /** Unreal-style Save All: dirty content modules only (level + registered assets). Not layout. */
  const saveAll = useCallback(async () => {
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return { saved: [], skipped: [], errors: [] };
    }
    const levelMod = {
      id: 'level',
      label: levelName || 'Level',
      isDirty: () => savedStateRef.current.isDirty(worldRef.current),
      save: async () => {
        // A cancelled or failed save must not be reported as saved (Package Game relies on it).
        if (!(await saveLevel())) throw new Error('not saved');
      },
    };
    const result = await runSaveAll([levelMod]);
    if (result.errors.length) {
      notify(`Save All: ${result.errors.map((e) => `${e.label} (${e.error})`).join('; ')}`);
    } else if (result.saved.length) {
      notify(`Saved ${result.saved.join(', ')}`);
    } else {
      notify('Nothing to save');
    }
    // A canvas or sequence saved from outside its workspace may be a new asset.
    if (result.saved.length) void refreshRegistry?.();
    return result;
  }, [levelName, notify, saveLevel, refreshRegistry]);

  /**
   * File → New Level… — create additive (empty) or subtractive (World Solid) level,
   * write to disk, and load it into the editor.
   */
  const createNewMap = useCallback(async ({
    fileName,
    mapMode = 'additive',
    seedLighting,
    skipDiscardConfirm = false,
  } = {}) => {
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before creating a new level');
      return null;
    }
    if (!skipDiscardConfirm && !(await confirmDiscardChanges('Create a new level'))) return null;

    const name = normalizeLevelFileName(fileName);
    if (!name) {
      notify('Enter a level filename.');
      return null;
    }

    const displayName = baseLevelName(name) || 'Untitled Level';
    const data = createNewMapLevelData({
      name: displayName,
      mapMode,
      gridSize: gridRef.current,
      // undefined → factory default (additive yes, subtractive no)
      ...(seedLighting !== undefined ? { seedLighting } : {}),
    });

    try {
      await levelSourceRef.current.save(name, data);
    } catch (err) {
      notify(`Create map failed: ${err.message}`);
      return null;
    }
    if (levelSourceRef.current === LEVELS_FOLDER_SOURCE) resetLevelChecklist(name);

    sessionStackRef.current = [];
    applyLevelData(data, {
      fileName: name,
      session: {
        kind: 'project',
        readOnlyDisk: false,
        lessonId: null,
        displayName: name,
        onDisk: true,
      },
      statusMessage: `New ${mapMode === 'subtractive' ? 'subtractive' : 'additive'} map: ${name}`,
    });
    rememberRecentLevel(name);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [
    confirmDiscardChanges,
    applyLevelData,
    refreshLevels,
    refreshRegistry,
    notify,
    levelSourceRef,
  ]);

  return {
    applyLevelData,
    beginTutorialSession,
    confirmDiscardChanges,
    createNewMap,
    endAllTutorialSessions,
    endTutorialSession,
    forgetTutorialReturn,
    loadLevel,
    loadLevelUnchecked,
    refreshLevels,
    restartTutorialSession,
    saveAll,
    saveLevel,
    saveLevelAs,
    saveTutorialWorkAs,
    setGridSize,
    setGridSnap,
  };
}
