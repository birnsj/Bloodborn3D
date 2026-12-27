import { useCallback, useEffect, useRef } from 'react';
import { loadCharacterPrefab, saveCharacterPrefab } from '../../io/charactersClient.js';
import { levelDataFromPrefab, prefabFromWorld } from '../../characters/characterPrefab.js';
import { useOwnedMapSession } from '../ownedMap/useOwnedMapSession.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';

/** Load / save the Prefab that belongs to the selected character. */
export function useCharacterOwnedMap({ characterId, getPrefabDefinition, setStatus }) {
  const map = useOwnedMapSession({ allowSkyboxActor: true });
  const loadedIdRef = useRef('');
  const prefabIdRef = useRef('');
  const prefabNameRef = useRef('Character');
  const loadTokenRef = useRef(0);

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
        const level = levelDataFromPrefab(prefab, prefabNameRef.current);
        map.session.load(level);
        loadedIdRef.current = characterId;
      } catch (err) {
        if (!cancelled) setStatus?.(err.message || 'Could not load the character Prefab.');
      }
    })();
    return () => { cancelled = true; };
  }, [characterId, map.session, setStatus]);

  // Prefab edits are saved by hand, so closing the tab has to ask first.
  useEffect(() => registerUnsavedProbe(
    () => loadedIdRef.current !== '' && map.session.isDirty(),
  ), [map.session]);

  const save = useCallback(async () => {
    if (!characterId || loadedIdRef.current !== characterId) return null;
    const definition = prefabFromWorld(map.session.world, {
      id: prefabIdRef.current,
      name: prefabNameRef.current,
    });
    const result = await saveCharacterPrefab(characterId, definition);
    map.session.markSaved();
    return result.prefab;
  }, [characterId, map.session]);

  /** Don't Save: clean at once, then put the saved Prefab back unless another character loads. */
  const discard = useCallback(() => {
    const id = loadedIdRef.current;
    if (!id) return;
    const token = loadTokenRef.current;
    map.session.markSaved();
    void loadCharacterPrefab(id).then((result) => {
      if (token !== loadTokenRef.current) return;
      map.session.load(levelDataFromPrefab(result.prefab, prefabNameRef.current));
    }).catch((err) => setStatus?.(err.message || 'Could not reload the character Prefab.'));
  }, [map.session, setStatus]);

  const placeDrop = useCallback(async (drop, position = { x: 80, y: 0, z: 80 }) => {
    if (!drop || drop.action !== 'place') return null;
    if (drop.assetKind === 'prefab') {
      const definition = await getPrefabDefinition?.(drop.assetId);
      return map.session.placePrefabAsset(definition, position, { snapY: false });
    }
    if (drop.assetKind === 'particle') {
      return map.session.placeParticleAsset(drop.entry, position, { snapY: false });
    }
    return map.session.placeMeshAsset(drop.entry, position, { snapY: false });
  }, [getPrefabDefinition, map.session]);

  return {
    session: map.session,
    world: map.world,
    revision: map.revision,
    dirty: map.dirty,
    canUndo: map.canUndo,
    canRedo: map.canRedo,
    selectedActorIds: map.selectedActorIds,
    save,
    discard,
    reload: async () => {
      if (!characterId) return;
      const result = await loadCharacterPrefab(characterId);
      const prefab = result.prefab;
      prefabIdRef.current = prefab?.id || result.character?.prefabId || prefabIdRef.current;
      prefabNameRef.current = result.character?.name || prefab?.name || prefabNameRef.current;
      map.session.load(levelDataFromPrefab(prefab, prefabNameRef.current));
    },
    placeDrop,
  };
}
