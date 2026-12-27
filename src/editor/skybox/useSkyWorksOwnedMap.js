import { useCallback, useEffect, useRef, useState } from 'react';
import { ownedSkySceneLevel } from '../../skybox/SkyboxDefinition.js';
import { loadSkySceneFile, saveSkySceneFile, skySceneExists } from '../../io/skySceneFileApi.js';
import { useOwnedMapSession } from '../ownedMap/useOwnedMapSession.js';
import { setSkyWorksMapEditing } from '../ownedMap/skyWorksMapEditingStore.js';

/**
 * Sky Works holds the Skybox map in its own world. The Level editor stays on the game map.
 */
export function useSkyWorksOwnedMap({ draft, mode, setStatus, getPrefabDefinition }) {
  const map = useOwnedMapSession({ allowSkyboxActor: false });
  const [editing, setEditing] = useState(false);
  const holdIdRef = useRef('');
  const openKeyRef = useRef('');
  const sceneName = draft?.id ? (ownedSkySceneLevel(draft.id) || draft.skySceneLevel) : null;

  useEffect(() => {
    setSkyWorksMapEditing(editing);
    return () => setSkyWorksMapEditing(false);
  }, [editing]);

  const openOwnedMap = useCallback(async ({ createIfMissing = false } = {}) => {
    if (!draft?.id || !sceneName) return null;
    if (mode === 'play') {
      setStatus?.('Stop Play before editing a sky scene.');
      return null;
    }
    try {
      const exists = await skySceneExists(sceneName);
      if (exists) {
        map.session.load(await loadSkySceneFile(sceneName));
      } else if (createIfMissing) {
        map.session.loadEmpty(sceneName);
      } else {
        setStatus?.(`Sky scene "${sceneName}" was not found.`);
        return null;
      }
      setEditing(true);
      return map.session.world;
    } catch (err) {
      setStatus?.(err.message || 'Could not open the sky map.');
      return null;
    }
  }, [draft?.id, map.session, mode, sceneName, setStatus]);

  const closeOwnedMap = useCallback(() => {
    holdIdRef.current = draft?.id || '';
    setEditing(false);
    setSkyWorksMapEditing(false);
  }, [draft?.id]);

  const saveOwnedMap = useCallback(async () => {
    if (!editing || !sceneName) return sceneName;
    await saveSkySceneFile(sceneName, map.session.serialize());
    map.session.markSaved();
    return sceneName;
  }, [editing, map.session, sceneName]);

  useEffect(() => {
    const assetId = draft?.id || '';
    if (assetId && holdIdRef.current && holdIdRef.current !== assetId) holdIdRef.current = '';
    if (!assetId || !draft?.skySceneLevel || mode === 'play') return undefined;
    if (holdIdRef.current === assetId) return undefined;
    const key = `${assetId}:${sceneName}`;
    if (openKeyRef.current === key && editing) return undefined;
    openKeyRef.current = key;
    void openOwnedMap({ createIfMissing: false });
    return undefined;
  }, [draft?.id, draft?.skySceneLevel, editing, mode, openOwnedMap, sceneName]);

  const placePrefabAsset = useCallback(async (assetOrId, position, options) => {
    const id = typeof assetOrId === 'string' ? assetOrId : assetOrId?.id;
    const definition = id && getPrefabDefinition ? await getPrefabDefinition(id) : assetOrId;
    return map.session.placePrefabAsset(definition, position, options);
  }, [getPrefabDefinition, map.session]);

  const previewSession = editing ? {
    world: map.world,
    revision: map.revision,
    selectedActorIds: map.selectedActorIds,
    selectActor: (...args) => map.session.selectActor(...args),
    duplicateSelected: (opts) => map.session.duplicateSelected(opts),
    previewActorPositions: (updates) => map.session.previewActorPositions(updates),
    previewActorLocalTransforms: (updates) => map.session.previewActorLocalTransforms(updates),
    commitTransforms: (changes, label) => map.session.commitTransforms(changes, label),
    placeMeshAsset: (asset, position, options) => map.session.placeMeshAsset(asset, position, options),
    placePrefabAsset,
    placeParticleAsset: (asset, position, options) => map.session.placeParticleAsset(asset, position, options),
  } : null;

  return {
    editing,
    dirty: editing && map.dirty,
    canUndo: editing && map.canUndo,
    canRedo: editing && map.canRedo,
    sceneName,
    session: map.session,
    world: map.world,
    selectedActorIds: map.selectedActorIds,
    previewSession,
    openOwnedMap,
    closeOwnedMap,
    saveOwnedMap,
    holdIdRef,
  };
}
