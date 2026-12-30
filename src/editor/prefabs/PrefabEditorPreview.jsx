import { useCallback, useMemo } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { OwnedMapViewport } from '../ownedMap/OwnedMapViewport.jsx';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { prefabNestingRefusal } from './prefabEditorDrop.js';
import { PrefabFirstPersonPreview } from './PrefabFirstPersonPreview.jsx';
import {
  PREFAB_PREVIEW_ASPECT_LABELS,
  PREFAB_PREVIEW_ASPECTS,
} from './prefabFirstPersonPreview.js';
import { createPrefabSocketViewportAddon } from './prefabSocketSceneAddon.js';
/** Prefab Editor scene view: owned-map preview, or first-person weapon positioning. */
export function PrefabEditorPreview({
  session,
  world,
  revision,
  selectedActorIds,
  prefabId = null,
  player = null,
  previewMode = 'prefab',
  onPreviewMode,
  aspectId = 'fit',
  onAspectId,
  firstPersonApplicable = false,
  onWeaponAttachLive,
  onWeaponAttachCommit,
  sockets = [],
  selectedSocketId = null,
  onSelectSocket,
  onCommitSocket,
}) {
  const { transformMode, gizmoSpace } = useEditor();
  const checkPrefab = useCallback(
    (dropId, getPrefabDefinition) => prefabNestingRefusal(prefabId, dropId, getPrefabDefinition),
    [prefabId],
  );
  const showFirstPerson = firstPersonApplicable && previewMode === 'firstPerson';
  const createSceneAddon = useCallback((view) => createPrefabSocketViewportAddon(view), []);
  const sceneAddonState = useMemo(() => ({
    sockets,
    selectedSocketId,
    transformMode,
    gizmoSpace,
    onSelectSocket,
    onCommitSocket,
  }), [sockets, selectedSocketId, transformMode, gizmoSpace, onSelectSocket, onCommitSocket]);

  return (
    <div className="bb-prefab-editor-preview">
      {firstPersonApplicable ? (
        <div className="bb-prefab-editor-preview__bar">
          <button
            type="button"
            className={`bb-btn${previewMode !== 'firstPerson' ? ' is-active' : ''}`}
            aria-pressed={previewMode !== 'firstPerson'}
            onClick={() => onPreviewMode?.('prefab')}
          >
            Prefab
          </button>
          <button
            type="button"
            className={`bb-btn${previewMode === 'firstPerson' ? ' is-active' : ''}`}
            aria-pressed={previewMode === 'firstPerson'}
            onClick={() => onPreviewMode?.('firstPerson')}
          >
            First Person
          </button>
          {showFirstPerson ? PREFAB_PREVIEW_ASPECTS.map((id) => (
            <button
              key={id}
              type="button"
              className={`bb-btn${aspectId === id ? ' is-active' : ''}`}
              aria-pressed={aspectId === id}
              onClick={() => onAspectId?.(id)}
            >
              {PREFAB_PREVIEW_ASPECT_LABELS[id]}
            </button>
          )) : null}
        </div>
      ) : null}
      {showFirstPerson ? (
        <PrefabFirstPersonPreview
          player={player}
          aspectId={aspectId}
          onWeaponAttachLive={onWeaponAttachLive}
          onWeaponAttachCommit={onWeaponAttachCommit}
        />
      ) : (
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
          frameActorsKey={prefabId || 'prefab'}
          createSceneAddon={createSceneAddon}
          sceneAddonState={sceneAddonState}
        />
      )}
    </div>
  );
}
