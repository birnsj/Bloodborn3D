import { useCallback } from 'react';
import { OwnedMapViewport } from '../ownedMap/OwnedMapViewport.jsx';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { prefabNestingRefusal } from './prefabEditorDrop.js';

/** Prefab Editor scene view: the shared owned-map viewport plus the prefab nesting check. */
export function PrefabEditorPreview({ session, world, revision, selectedActorIds, prefabId = null }) {
  const checkPrefab = useCallback(
    (dropId, getPrefabDefinition) => prefabNestingRefusal(prefabId, dropId, getPrefabDefinition),
    [prefabId],
  );
  return (
    <OwnedMapViewport
      session={session}
      world={world}
      revision={revision}
      selectedActorIds={selectedActorIds}
      storageKey={PREVIEW_VIEWPORT_STORAGE.prefab}
      label="Prefab"
      targetLabel="Prefab"
      checkPrefab={checkPrefab}
      className="bb-owned-map-viewport--divided"
    />
  );
}
