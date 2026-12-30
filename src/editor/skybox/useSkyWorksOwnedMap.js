import { useCallback, useEffect, useRef, useState } from 'react';
import { ownedSkySceneLevel } from '../../skybox/SkyboxDefinition.js';
import { loadSkySceneFile, saveSkySceneFile, skySceneExists } from '../../io/skySceneFileApi.js';
import { useOwnedMapSession } from '../ownedMap/useOwnedMapSession.js';

/**
 * Sky Works holds the Skybox map in its own world. The Level editor stays on the game map.
 */
export function useSkyWorksOwnedMap({ draft, mode, setStatus }) {
  const map = useOwnedMapSession({ allowSkyboxActor: false });
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [holdId, setHoldId] = useState('');
  const [loadFailedId, setLoadFailedId] = useState('');
  const holdIdRef = useRef('');
  const openingRef = useRef(false);
  const openKeyRef = useRef('');
  const loadGenRef = useRef(0);
  const sceneName = draft?.id ? (ownedSkySceneLevel(draft.id) || draft.skySceneLevel) : null;
  const assetId = draft?.id || '';
  if (assetId && holdId && holdId !== assetId) setHoldId('');
  if (assetId && loadFailedId && loadFailedId !== assetId) setLoadFailedId('');
  // Show the owned-map layout as soon as this skybox is known to have a scene, like the
  // Prefab Editor keeps its hierarchy pane up while the prefab file loads.
  const mapVisible = Boolean(
    editing
    || opening
    || (
      draft?.id
      && draft.skySceneLevel
      && holdId !== draft.id
      && loadFailedId !== draft.id
      && mode !== 'play'
    )
  );

  const openOwnedMap = useCallback(async ({ createIfMissing = false } = {}) => {
    if (!draft?.id || !sceneName) return null;
    if (mode === 'play') {
      setStatus?.('Stop Play before editing a sky scene.');
      return null;
    }
    const gen = ++loadGenRef.current;
    holdIdRef.current = '';
    setHoldId('');
    setLoadFailedId('');
    openingRef.current = true;
    setOpening(true);
    map.session.loadEmpty(sceneName);
    try {
      const exists = await skySceneExists(sceneName);
      if (gen !== loadGenRef.current) return null;
      if (exists) {
        const data = await loadSkySceneFile(sceneName);
        if (gen !== loadGenRef.current) return null;
        map.session.load(data);
      } else if (createIfMissing) {
        map.session.loadEmpty(sceneName);
      } else {
        setStatus?.(`Sky scene "${sceneName}" was not found.`);
        openingRef.current = false;
        setOpening(false);
        setEditing(false);
        setLoadFailedId(draft.id);
        return null;
      }
      openingRef.current = false;
      setOpening(false);
      setEditing(true);
      return map.session.world;
    } catch (err) {
      if (gen !== loadGenRef.current) return null;
      setStatus?.(err.message || 'Could not open the sky map.');
      openingRef.current = false;
      setOpening(false);
      setEditing(false);
      setLoadFailedId(draft.id);
      return null;
    }
  }, [draft, map.session, mode, sceneName, setStatus]);

  const closeOwnedMap = useCallback(() => {
    loadGenRef.current += 1;
    holdIdRef.current = draft?.id || '';
    setHoldId(draft?.id || '');
    openingRef.current = false;
    setOpening(false);
    setEditing(false);
  }, [draft?.id]);

  const saveOwnedMap = useCallback(async () => {
    if (!editing || !sceneName) return sceneName;
    await saveSkySceneFile(sceneName, map.session.serialize());
    map.session.markSaved();
    return sceneName;
  }, [editing, map.session, sceneName]);

  useEffect(() => {
    if (assetId && holdIdRef.current && holdIdRef.current !== assetId) {
      holdIdRef.current = '';
    }
    if (!assetId || !draft?.skySceneLevel || mode === 'play') return undefined;
    if (holdIdRef.current === assetId || loadFailedId === assetId) return undefined;
    const key = `${assetId}:${sceneName}`;
    if (openKeyRef.current === key && (editing || openingRef.current)) return undefined;
    openKeyRef.current = key;
    void openOwnedMap({ createIfMissing: false });
    return undefined;
  }, [assetId, draft?.skySceneLevel, editing, loadFailedId, mode, openOwnedMap, sceneName]);

  return {
    editing,
    mapVisible,
    dirty: editing && map.dirty,
    canUndo: editing && map.canUndo,
    canRedo: editing && map.canRedo,
    sceneName,
    session: map.session,
    world: map.world,
    revision: map.revision,
    selectedActorIds: map.selectedActorIds,
    openOwnedMap,
    closeOwnedMap,
    saveOwnedMap,
    holdIdRef,
  };
}
