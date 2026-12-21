import { useCallback, useEffect, useRef } from 'react';
import { loadCharacterMap, saveCharacterMap } from '../../io/charactersClient.js';
import { useOwnedMapSession } from '../ownedMap/useOwnedMapSession.js';

/** Load / save the editor-only map that belongs to the selected character. */
export function useCharacterOwnedMap({ characterId, getPrefabDefinition, setStatus }) {
  const map = useOwnedMapSession({ allowSkyboxActor: true });
  const loadedIdRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    loadedIdRef.current = '';
    if (!characterId) return undefined;
    void (async () => {
      try {
        const result = await loadCharacterMap(characterId);
        if (cancelled) return;
        map.session.load(result.map);
        loadedIdRef.current = characterId;
      } catch (err) {
        if (!cancelled) setStatus?.(err.message || 'Could not load the character map.');
      }
    })();
    return () => { cancelled = true; };
  }, [characterId, map.session, setStatus]);

  const save = useCallback(async () => {
    if (!characterId || loadedIdRef.current !== characterId) return null;
    const result = await saveCharacterMap(characterId, map.session.serialize());
    map.session.markSaved();
    return result.map;
  }, [characterId, map.session]);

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
    selectedActorIds: map.selectedActorIds,
    save,
    placeDrop,
  };
}
