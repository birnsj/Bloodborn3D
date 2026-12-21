import { useCallback } from 'react';
import { loadEditorSettings } from '../editorSettingsPrefs.js';
import { clearFaceTextureIntent } from '../projectArt/faceTextureIntent.js';
import { closeExternalPlayWindow, isExternalPlayActive, openExternalPlayWindow, unsavedAssetsPlayNotice } from '../play/externalPlayWindow.js';
import { listDirtySaveAllModules } from '../saveAllRegistry.js';
import { isSkyWorksMapEditing } from '../ownedMap/skyWorksMapEditingStore.js';

// Play (in-editor or external window) and Stop. Moved verbatim out of EditorContext.jsx.
export function usePlayControl({
  clearSelectedSurfaceState,
  clearGeometrySelectionState,
  setWorld,
  setSelectedActorIds,
  setMode,
  setPlayStarting,
  setTool,
  runtimeRef,
  bump,
  setStatus,
  notify,
  worldRef,
  levelNameRef,
  isSkyScene,
}) {
  const endExternalPlayUi = useCallback(() => {
    setMode('edit');
    setStatus('Edit mode restored');
    bump();
  }, [bump, setStatus]);

  const play = useCallback(async () => {
    if (isSkyScene || isSkyWorksMapEditing()) {
      setStatus('Play is not available in the sky scene editor');
      return;
    }
    const runtime = runtimeRef.current;
    // A second click while Rapier is still initializing must not start another session.
    if (!runtime || runtime.isPlayActive || isExternalPlayActive()) return;
    clearFaceTextureIntent();
    setTool('select');

    const settings = loadEditorSettings();
    try {
      const opened = openExternalPlayWindow({
        world: worldRef.current || runtime.world,
        settings,
        levelName: levelNameRef.current,
        onClosed: () => {
          endExternalPlayUi();
        },
      });
      if (opened) {
        setMode('play');
        const unsaved = unsavedAssetsPlayNotice(
          listDirtySaveAllModules().map((m) => m.label || m.id),
        );
        setStatus(`Play window · ${opened.label} — close window or Stop${unsaved}`);
        return;
      }
      setStatus('Play mode — click viewport to capture mouse');
      // History is kept: commands address actors by id and Stop restores the
      // same ids, so Undo/Redo remain valid across a Play session.
      setPlayStarting(true);
      try {
        await runtime.play();
      } finally {
        setPlayStarting(false);
      }
    } catch (err) {
      closeExternalPlayWindow();
      setMode('edit');
      notify(`Play failed: ${err.message}`);
    }
  }, [notify, setStatus, setTool, endExternalPlayUi, isSkyScene]);

  const stop = useCallback(() => {
    const runtime = runtimeRef.current;
    const hadExternal = isExternalPlayActive();
    closeExternalPlayWindow();
    if (hadExternal) {
      endExternalPlayUi();
      return;
    }
    if (!runtime) return;
    runtime.stop();
    setWorld(runtime.world);
    setSelectedActorIds([]);
    clearGeometrySelectionState();
    clearSelectedSurfaceState();
    setStatus('Edit mode restored');
    bump();
  }, [
    bump,
    clearGeometrySelectionState,
    clearSelectedSurfaceState,
    setStatus,
    endExternalPlayUi,
  ]);

  return { play, stop };
}
