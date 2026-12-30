import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCharacterPrefab, saveCharacterPrefab } from '../../io/charactersClient.js';
import {
  characterPrefabEditState,
  prefabFromWorld,
} from '../../characters/characterPrefab.js';
import { clonePrefabSockets } from '../../prefabs/prefabSockets.js';
import { useOwnedMapSession } from '../ownedMap/useOwnedMapSession.js';
import { placeOwnedMapDrop } from '../ownedMap/ownedMapPlacement.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';
import {
  createPrefabEditorUndoState,
  notePrefabMapEdit,
  prefabEditorCanRedo,
  prefabEditorCanUndo,
  redoPrefabEditor,
  resetPrefabEditorUndo,
  undoPrefabEditor,
} from '../prefabs/prefabEditorUndo.js';

function socketsKey(sockets) {
  return JSON.stringify(clonePrefabSockets(sockets));
}

/** Load / save the Prefab that belongs to the selected character. */
export function useCharacterOwnedMap({ characterId, getPrefabDefinition, setStatus }) {
  const map = useOwnedMapSession({ allowSkyboxActor: true });
  const loadedIdRef = useRef('');
  const prefabIdRef = useRef('');
  const prefabNameRef = useRef('Character');
  const loadTokenRef = useRef(0);
  const undoRef = useRef(createPrefabEditorUndoState());
  const lastMapRevRef = useRef(0);
  const applyingHistoryRef = useRef(false);
  const socketsRef = useRef([]);
  const savedSocketsKeyRef = useRef('[]');
  const [sockets, setSocketsState] = useState([]);
  const [savedSocketsKey, setSavedSocketsKey] = useState('[]');
  const [undoFlags, setUndoFlags] = useState({ canUndo: false, canRedo: false });

  const setSockets = (next) => {
    const normalized = clonePrefabSockets(next);
    socketsRef.current = normalized;
    setSocketsState(normalized);
  };

  const refreshUndoFlags = (mapCanUndo = map.session.snapshot().canUndo, mapCanRedo = map.session.snapshot().canRedo) => {
    setUndoFlags({
      canUndo: prefabEditorCanUndo(undoRef.current, mapCanUndo),
      canRedo: prefabEditorCanRedo(undoRef.current, mapCanRedo),
    });
  };

  const applyLoadedPrefab = useCallback((prefab, name) => {
    const loaded = characterPrefabEditState(prefab, name);
    map.session.load(loaded.level);
    const nextSockets = clonePrefabSockets(loaded.sockets);
    socketsRef.current = nextSockets;
    setSocketsState(nextSockets);
    map.session.setSockets(nextSockets);
    const key = socketsKey(nextSockets);
    savedSocketsKeyRef.current = key;
    setSavedSocketsKey(key);
    resetPrefabEditorUndo(undoRef.current);
    lastMapRevRef.current = map.session.snapshot().revision;
    setUndoFlags({ canUndo: false, canRedo: false });
  }, [map.session]);

  useEffect(() => {
    let cancelled = false;
    loadTokenRef.current += 1;
    loadedIdRef.current = '';
    prefabIdRef.current = '';
    if (!characterId) return undefined;
    void (async () => {
      try {
        const result = await loadCharacterPrefab(characterId);
        if (cancelled) return;
        const prefab = result.prefab;
        prefabIdRef.current = prefab?.id || result.character?.prefabId || '';
        prefabNameRef.current = result.character?.name || prefab?.name || 'Character';
        applyLoadedPrefab(prefab, prefabNameRef.current);
        loadedIdRef.current = characterId;
      } catch (err) {
        if (!cancelled) setStatus?.(err.message || 'Could not load the character Prefab.');
      }
    })();
    return () => { cancelled = true; };
  }, [characterId, applyLoadedPrefab, setStatus]);

  useEffect(() => map.session.subscribe(() => {
    const snap = map.session.snapshot();
    if (applyingHistoryRef.current) {
      lastMapRevRef.current = snap.revision;
      return;
    }
    if (snap.revision === lastMapRevRef.current) return;
    lastMapRevRef.current = snap.revision;
    if (!snap.canUndo) return;
    notePrefabMapEdit(undoRef.current);
    setUndoFlags({
      canUndo: prefabEditorCanUndo(undoRef.current, snap.canUndo),
      canRedo: prefabEditorCanRedo(undoRef.current, snap.canRedo),
    });
  }), [map.session]);

  useEffect(() => registerUnsavedProbe(
    () => loadedIdRef.current !== '' && (
      map.session.isDirty() || socketsKey(socketsRef.current) !== savedSocketsKeyRef.current
    ),
  ), [map.session]);

  const commitSockets = useCallback((next, { record = true } = {}) => {
    const normalized = clonePrefabSockets(next);
    if (record) map.session.commitSockets(normalized);
    else map.session.setSockets(normalized);
    const synced = clonePrefabSockets(map.session.world.sockets);
    setSockets(synced);
    refreshUndoFlags();
  }, [map.session]);

  const save = useCallback(async () => {
    if (!characterId || loadedIdRef.current !== characterId) return null;
    const definition = prefabFromWorld(map.session.world, {
      id: prefabIdRef.current,
      name: prefabNameRef.current,
      sockets: socketsRef.current,
    });
    const result = await saveCharacterPrefab(characterId, definition);
    map.session.markSaved();
    const key = socketsKey(socketsRef.current);
    savedSocketsKeyRef.current = key;
    setSavedSocketsKey(key);
    return result.prefab;
  }, [characterId, map.session]);

  const discard = useCallback(() => {
    const id = loadedIdRef.current;
    if (!id) return;
    const token = loadTokenRef.current;
    map.session.markSaved();
    savedSocketsKeyRef.current = socketsKey(socketsRef.current);
    setSavedSocketsKey(savedSocketsKeyRef.current);
    void loadCharacterPrefab(id).then((result) => {
      if (token !== loadTokenRef.current) return;
      applyLoadedPrefab(result.prefab, prefabNameRef.current);
    }).catch((err) => setStatus?.(err.message || 'Could not reload the character Prefab.'));
  }, [applyLoadedPrefab, map.session, setStatus]);

  const undo = useCallback(() => {
    applyingHistoryRef.current = true;
    undoPrefabEditor(undoRef.current, {
      undoMap: () => map.session.undo(),
      setSockets: (next) => {
        setSockets(next);
        map.session.setSockets(next);
      },
    });
    setSockets(clonePrefabSockets(map.session.world.sockets));
    applyingHistoryRef.current = false;
    lastMapRevRef.current = map.session.snapshot().revision;
    refreshUndoFlags();
  }, [map.session]);

  const redo = useCallback(() => {
    applyingHistoryRef.current = true;
    redoPrefabEditor(undoRef.current, {
      redoMap: () => map.session.redo(),
      setSockets: (next) => {
        setSockets(next);
        map.session.setSockets(next);
      },
    });
    setSockets(clonePrefabSockets(map.session.world.sockets));
    applyingHistoryRef.current = false;
    lastMapRevRef.current = map.session.snapshot().revision;
    refreshUndoFlags();
  }, [map.session]);

  const placeDrop = useCallback(async (drop, position = { x: 80, y: 0, z: 80 }) => {
    if (!drop || drop.action !== 'place') return null;
    const { placed } = await placeOwnedMapDrop({
      session: map.session,
      drop,
      pose: { position },
      getPrefabDefinition,
    });
    return placed || null;
  }, [getPrefabDefinition, map.session]);

  const visibleSockets = characterId ? sockets : [];

  return {
    session: map.session,
    world: map.world,
    revision: map.revision,
    dirty: Boolean(map.dirty || socketsKey(visibleSockets) !== savedSocketsKey),
    canUndo: undoFlags.canUndo || map.canUndo,
    canRedo: undoFlags.canRedo || map.canRedo,
    selectedActorIds: map.selectedActorIds,
    sockets: visibleSockets,
    commitSockets,
    save,
    discard,
    undo,
    redo,
    reload: async () => {
      if (!characterId) return;
      const result = await loadCharacterPrefab(characterId);
      const prefab = result.prefab;
      prefabIdRef.current = prefab?.id || result.character?.prefabId || prefabIdRef.current;
      prefabNameRef.current = result.character?.name || prefab?.name || prefabNameRef.current;
      applyLoadedPrefab(prefab, prefabNameRef.current);
    },
    placeDrop,
  };
}
