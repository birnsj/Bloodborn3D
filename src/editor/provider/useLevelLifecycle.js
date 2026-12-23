// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
import { useCallback } from 'react';
import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { World } from '../../core/World.js';
import {
  LEVELS_FOLDER_SOURCE,
  bareSkySceneName,
  createSkySceneSource,
} from './levelSources.js';
import { skySceneExists } from '../../io/skySceneFileApi.js';
import { levelFingerprint } from '../dirtyTracking.js';
import { copyLevelChecklist } from '../checklists/levelChecklistApi.js';
import { runSaveAll } from '../saveAllRegistry.js';
import { createNewMapLevelData, normalizeLevelFileName as normalizeNewMapFileName } from '../newMapFactory.js';
import { rememberRecentLevel } from '../recentLevels.js';
import { pickSaveLevelFile } from '../../io/levelFileApi.js';
import { DEFAULT_GRID_EDITOR_UNITS, GRID_INCREMENTS } from '../../core/units.js';
import { revealConstructionGrid } from '../viewport/revealConstructionGrid.js';
import { emptyGeometrySelection } from '../geometryEditing/geometrySelection.js';
import { levelPublicUrlCandidates } from '../../assets/levelRoots.js';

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
  isSkySceneRef,
  levelName,
  levelNameRef,
  levelSession,
  /** Always-current source; begin/end sky session update this synchronously before load/save. */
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
  setIsSkyScene,
  setLevelName,
  setLevelSession,
  setLevelSourceState,
  setLevels,
  setMode,
  setSelectedActorIds,
  setSelectedSurfaceState,
  setSelectedSurfacesState,
  setStatus,
  setTool,
  setWorld,
  skySceneSavedRef,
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
    const wasOn = gridSnapRef.current !== false;
    const next = typeof value === 'function' ? value(gridSnapRef.current) : Boolean(value);
    setGridSnapState(next);
    if (next && !wasOn) {
      persistGridPrefs({ gridSnap: next, showGrid: true });
      revealConstructionGrid();
      return;
    }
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
    // Keep the ref in sync immediately so place-after-load (e.g. Skybox Preview → sky scene)
    // does not wait for the next React render.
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
    try { await refreshRegistry?.(); } catch { /* non-fatal */ }
    // A sky-scene session can start while this load is in flight (Sky Works opens
    // the linked scene as soon as the skybox is showing). Applying the project
    // level afterward would replace the sky world and leave Done editing with
    // nothing to restore.
    const source = levelSourceRef.current;
    const skyAtStart = isSkySceneRef.current;
    const data = await source.load(name);
    if (isSkySceneRef.current !== skyAtStart || levelSourceRef.current !== source) {
      return null;
    }
    const kind = skyAtStart ? 'skyScene' : 'project';
    const world = applyLevelData(data, {
      fileName: name,
      session: {
        kind,
        readOnlyDisk: false,
        lessonId: null,
        displayName: name,
      },
      statusMessage: `Loaded ${name}`,
    });
    if (kind === 'project') rememberRecentLevel(name);
    return world;
  }, [applyLevelData, setStatus, levelSourceRef, isSkySceneRef, refreshRegistry]);

  /** True when the current world differs from its last loaded/saved state. */
  const isDirtyNow = useCallback(
    () => savedStateRef.current.isDirty(worldRef.current),
    [],
  );

  /** Resolves true when it is safe to replace the world (clean, or user agreed). */
  const confirmDiscardChanges = useCallback(async (actionLabel = 'Continue') => {
    if (!isDirtyNow()) return true;
    return dialogs.confirm(
      `“${levelNameRef.current}” has unsaved changes. ${actionLabel} and discard them?`,
      { title: 'Unsaved Changes', confirmLabel: 'Discard Changes', tone: 'warning' },
    );
  }, [dialogs, isDirtyNow]);

  /** User-facing load (menus): confirms before discarding edits, reports errors. */
  const loadLevel = useCallback(async (name) => {
    if (isSkySceneRef.current) {
      notify('Finish sky scene editing (Done editing) before opening a level.');
      return null;
    }
    if (!(await confirmDiscardChanges(`Load ${name}`))) return null;
    try {
      return await loadLevelUnchecked(name);
    } catch (err) {
      notify(`Load failed: ${err.message}`);
      return null;
    }
  }, [confirmDiscardChanges, loadLevelUnchecked, notify, isSkySceneRef]);

  const beginTutorialSession = useCallback(async ({ lessonId, levelData, starterPath }) => {
    if (!lessonId) throw new Error('beginTutorialSession requires lessonId');
    if (isSkySceneRef.current || levelSession.kind === 'skyScene') {
      notify('Finish sky scene editing before starting a tutorial.');
      return null;
    }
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
        levelSource: levelSourceRef.current,
        isSkyScene: false,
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
  }, [applyLevelData, levelName, levelSession, isSkySceneRef, levelSourceRef, notify]);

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
    if (prev.levelSource) {
      levelSourceRef.current = prev.levelSource;
      setLevelSourceState?.(prev.levelSource);
    }
    if (prev.isSkyScene != null) {
      isSkySceneRef.current = Boolean(prev.isSkyScene);
      setIsSkyScene?.(Boolean(prev.isSkyScene));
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
  }, [applyLevelData, levelSourceRef, isSkySceneRef, setLevelSourceState, setIsSkyScene]);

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
    let name = String(fileName || '').trim();
    if (!name) return null;
    if (!name.endsWith('.json')) name = `${name}.json`;
    // Basename only — matches level file API safety rules.
    name = name.split(/[/\\]/).pop();
    const data = serializeLevel(world);
    data.name = data.name || name.replace(/\.json$/i, '');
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
    levelSourceRef.current = LEVELS_FOLDER_SOURCE;
    setLevelSourceState?.(LEVELS_FOLDER_SOURCE);
    isSkySceneRef.current = false;
    setIsSkyScene?.(false);
    setLevelSession({
      kind: 'project',
      readOnlyDisk: false,
      lessonId: null,
      displayName: name,
    });
    if (levelSourceRef.current === LEVELS_FOLDER_SOURCE) await copyLevelChecklist(levelNameRef.current, name);
    setLevelName(name);
    notify(`Saved tutorial work as ${name}`);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [world, notify, refreshLevels, refreshRegistry, levelSourceRef, isSkySceneRef, setLevelSourceState, setIsSkyScene]);

  const normalizeLevelFileName = useCallback((fileName) => {
    let name = String(fileName || '').trim();
    if (!name) return null;
    if (!name.endsWith('.json')) name = `${name}.json`;
    // Basename only — matches level file API safety rules.
    return name.split(/[/\\]/).pop() || null;
  }, []);

  const writeLevelFile = useCallback(async (fileName) => {
    if (!world) return null;
    // Sky scenes use bare names (`city-sky`); the API rejects `city-sky.json`. Project levels
    // keep the `.json` suffix. Saving the open project level keeps its folder (Levels/Sub/).
    let name;
    if (isSkySceneRef.current) {
      name = bareSkySceneName(fileName);
    } else {
      const keepsFolder = fileName === levelNameRef.current && String(fileName).includes('/');
      name = keepsFolder ? String(fileName) : normalizeLevelFileName(fileName);
    }
    if (!name) return null;
    const data = serializeLevel(world);
    data.name = data.name || name.replace(/\.json$/i, '');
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
    notify(`Saved ${name}`);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [world, normalizeLevelFileName, notify, refreshLevels, refreshRegistry, levelSourceRef, isSkySceneRef]);

  const saveLevel = useCallback(async () => {
    if (!world) return;
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return;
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
        return;
      }
      if (picked?.cancelled || !picked?.name) return;
      await saveTutorialWorkAs(picked.name);
      return;
    }
    return writeLevelFile(levelName);
  }, [world, levelName, notify, levelSession, saveTutorialWorkAs, writeLevelFile]);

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
        await saveLevel();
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
    return result;
  }, [levelName, notify, saveLevel]);

  const saveLevelAs = useCallback(async () => {
    if (!world) return;
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return;
    }
    if (isSkySceneRef.current || levelSession.kind === 'skyScene') {
      notify('Use Save Sky Scene As in the Skybox editor to name a sky scene.');
      return;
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
      return;
    }
    if (picked?.cancelled || !picked?.name) return;
    if (levelSession.readOnlyDisk || levelSession.kind === 'tutorial') {
      await saveTutorialWorkAs(picked.name);
      return;
    }
    await writeLevelFile(picked.name);
  }, [world, levelName, notify, levelSession, saveTutorialWorkAs, writeLevelFile, isSkySceneRef]);

  /**
   * Save the open sky scene under a new bare name (no `.json`). Updates the session
   * display name so later Save writes to the same file.
   */
  const saveSkySceneAs = useCallback(async (bareName) => {
    if (!world) return null;
    if (!isSkySceneRef.current && levelSession.kind !== 'skyScene') {
      notify('Save Sky Scene As is only available while editing a sky scene.');
      return null;
    }
    if (runtimeRef.current?.mode === 'play') {
      notify('Stop Play before saving');
      return null;
    }
    const name = bareSkySceneName(bareName);
    if (!name) {
      notify('Sky scene needs a valid name (letters, digits, - and _).');
      return null;
    }
    const written = await writeLevelFile(name);
    if (!written) return null;
    setLevelSession((prev) => ({
      ...prev,
      kind: 'skyScene',
      readOnlyDisk: false,
      displayName: written,
    }));
    return written;
  }, [world, levelSession.kind, notify, writeLevelFile, isSkySceneRef, setLevelSession]);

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
    if (isSkySceneRef.current) {
      notify('Finish sky scene editing (Done editing) before creating a new level.');
      return null;
    }
    if (!skipDiscardConfirm && !(await confirmDiscardChanges('Create a new level'))) return null;

    const name = normalizeNewMapFileName(fileName)
      || normalizeLevelFileName(fileName);
    if (!name) {
      notify('Enter a level filename.');
      return null;
    }

    const displayName = name.replace(/\.json$/i, '') || 'Untitled Level';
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

    sessionStackRef.current = [];
    applyLevelData(data, {
      fileName: name,
      session: {
        kind: 'project',
        readOnlyDisk: false,
        lessonId: null,
        displayName: name,
      },
      statusMessage: `New ${mapMode === 'subtractive' ? 'subtractive' : 'additive'} map: ${name}`,
    });
    rememberRecentLevel(name);
    await refreshLevels();
    void refreshRegistry?.();
    return name;
  }, [
    confirmDiscardChanges,
    normalizeLevelFileName,
    applyLevelData,
    refreshLevels,
    refreshRegistry,
    notify,
    levelSourceRef,
    isSkySceneRef,
  ]);

  /**
   * Temporarily load a sky scene into the shell Level panels (tutorial-session style).
   * Snapshots the open level in memory (keeps dirty fingerprint); does not force-save.
   * Returns false when refused; null on soft failure; the sky world on success.
   */
  const beginSkySceneSession = useCallback(async ({
    sceneName,
    createIfMissing = false,
    onSceneSaved = null,
  } = {}) => {
    const name = bareSkySceneName(sceneName);
    if (!name) {
      notify('Sky scene needs a valid name (letters, digits, - and _).');
      return null;
    }
    if (isSkySceneRef.current || levelSession.kind === 'skyScene') {
      notify('Already editing a sky scene. Choose Done editing first.');
      return null;
    }
    if (levelSession.kind === 'tutorial') {
      notify('Finish the tutorial before editing a sky scene.');
      return null;
    }
    if (runtimeRef.current?.mode === 'play') {
      runtimeRef.current.stop();
      setMode('edit');
    }

    const currentWorld = worldRef.current;
    if (currentWorld) {
      sessionStackRef.current.push({
        snapshot: serializeLevel(currentWorld),
        levelName: levelNameRef.current,
        session: { ...levelSession },
        savedFingerprint: savedStateRef.current.savedFingerprint,
        levelSource: levelSourceRef.current,
        isSkyScene: false,
      });
    }

    if (skySceneSavedRef) skySceneSavedRef.current = onSceneSaved;
    const skySource = createSkySceneSource({
      onAfterSave: async (bare) => {
        await skySceneSavedRef?.current?.(bare);
      },
    });
    levelSourceRef.current = skySource;
    setLevelSourceState?.(skySource);
    // Save/load guards read the ref while the sky file loads. Preview mounts on React state,
    // so that state waits until the sky world is applied.
    isSkySceneRef.current = true;

    const session = {
      kind: 'skyScene',
      readOnlyDisk: false,
      lessonId: null,
      displayName: name,
    };

    const restoreAfterFailure = () => {
      const prev = sessionStackRef.current.pop();
      if (skySceneSavedRef) skySceneSavedRef.current = null;
      if (prev?.levelSource) {
        levelSourceRef.current = prev.levelSource;
        setLevelSourceState?.(prev.levelSource);
      } else {
        levelSourceRef.current = LEVELS_FOLDER_SOURCE;
        setLevelSourceState?.(LEVELS_FOLDER_SOURCE);
      }
      isSkySceneRef.current = false;
      setIsSkyScene?.(false);
      if (prev) {
        applyLevelData(prev.snapshot, {
          fileName: prev.levelName,
          session: prev.session,
          savedFingerprint: prev.savedFingerprint,
        });
      }
    };

    try {
      const exists = await skySceneExists(name);
      if (exists) {
        const data = await skySource.load(name);
        const skyWorld = applyLevelData(data, {
          fileName: name,
          session,
          statusMessage: `Editing sky scene ${name}`,
        });
        setIsSkyScene?.(true);
        return skyWorld;
      }
      if (!createIfMissing) {
        notify(`Sky scene "${name}" was not found.`);
        restoreAfterFailure();
        return null;
      }
      const skyWorld = applyLevelData(
        serializeLevel(new World({ name, schemaVersion: 2 })),
        {
          fileName: name,
          session,
          statusMessage: `New sky scene ${name} (not saved yet)`,
          savedFingerprint: '',
        },
      );
      setIsSkyScene?.(true);
      return skyWorld;
    } catch (err) {
      notify(`Sky scene: ${err.message}`);
      restoreAfterFailure();
      return null;
    }
  }, [
    applyLevelData,
    levelSession,
    levelNameRef,
    levelSourceRef,
    isSkySceneRef,
    notify,
    setIsSkyScene,
    setLevelSourceState,
    setMode,
    skySceneSavedRef,
  ]);

  /**
   * Restore the stacked project level after a sky scene session.
   * Returns false if the user cancels a dirty-sky discard prompt; otherwise the restored world or null.
   */
  const endSkySceneSession = useCallback(async ({ discardSky = false } = {}) => {
    if (!isSkySceneRef.current && levelSession.kind !== 'skyScene') return null;

    if (!discardSky && isDirtyNow()) {
      const discard = await dialogs.confirm('Discard unsaved sky scene changes?', {
        title: 'Unsaved sky scene',
        confirmLabel: 'Discard',
        cancelLabel: 'Stay',
      });
      if (!discard) return false;
    }

    if (skySceneSavedRef) skySceneSavedRef.current = null;
    const prev = sessionStackRef.current.pop();
    levelSourceRef.current = prev?.levelSource || LEVELS_FOLDER_SOURCE;
    setLevelSourceState?.(levelSourceRef.current);
    isSkySceneRef.current = Boolean(prev?.isSkyScene);
    setIsSkyScene?.(Boolean(prev?.isSkyScene));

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
  }, [
    applyLevelData,
    dialogs,
    isDirtyNow,
    isSkySceneRef,
    levelSession.kind,
    levelSourceRef,
    setIsSkyScene,
    setLevelSession,
    setLevelSourceState,
    skySceneSavedRef,
  ]);

  return {
    applyLevelData,
    beginSkySceneSession,
    beginTutorialSession,
    confirmDiscardChanges,
    createNewMap,
    endAllTutorialSessions,
    endSkySceneSession,
    endTutorialSession,
    loadLevel,
    loadLevelUnchecked,
    refreshLevels,
    restartTutorialSession,
    saveAll,
    saveLevel,
    saveLevelAs,
    saveSkySceneAs,
    saveTutorialWorkAs,
    setGridSize,
    setGridSnap,
  };
}
