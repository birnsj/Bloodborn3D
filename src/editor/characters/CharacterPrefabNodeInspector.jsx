import { AssetSelect } from '../assets/AssetSelect.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { OwnedMapInspector } from '../ownedMap/OwnedMapInspector.jsx';
import { PrefabSocketInspector } from '../prefabs/PrefabSocketInspector.jsx';
import { isCharacterPrefabSkeletalActor } from '../../characters/characterPrefabMesh.js';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';

function meshChoicesFor(actor, meshes) {
  const list = Array.isArray(meshes) ? meshes : [];
  const skeletal = isCharacterPrefabSkeletalActor(actor);
  const currentId = actor?.getComponent?.('StaticMesh')?.assetId || null;
  const filtered = list.filter((mesh) => (
    skeletal ? isSkeletalMeshAsset(mesh) : !isSkeletalMeshAsset(mesh)
  ));
  if (!currentId || filtered.some((mesh) => mesh.id === currentId)) return filtered;
  const current = list.find((mesh) => mesh.id === currentId);
  return current ? [current, ...filtered] : filtered;
}

/** Right-inspector fields for the selected Character Prefab actor or socket. */
export function CharacterPrefabNodeInspector({
  session,
  world,
  selectedActorIds,
  sockets = [],
  selectedSocketId = null,
  meshes = [],
  boneNames = [],
  disabled = false,
  onChangeSocket = null,
}) {
  const socket = selectedSocketId
    ? (sockets || []).find((entry) => entry.id === selectedSocketId) || null
    : null;
  if (socket) {
    return (
      <PrefabSocketInspector
        socket={socket}
        disabled={disabled}
        boneNames={boneNames}
        showBonePicker
        onChange={(next) => onChangeSocket?.(next)}
      />
    );
  }
  const selected = selectedActorIds?.[0] && world ? world.getActor(selectedActorIds[0]) : null;
  if (!selected) return null;
  const mesh = selected.getComponent?.('StaticMesh') || null;
  return (
    <div>
      {mesh ? (
        <label className="bb-field" {...helpProps('characters.prefabMeshAsset')}>
          <span className="bb-field-caption">
            {isCharacterPrefabSkeletalActor(selected) ? 'Skeletal mesh' : 'Static mesh'}
          </span>
          <AssetSelect
            disabled={disabled}
            value={mesh.assetId || ''}
            assets={meshChoicesFor(selected, meshes)}
            emptyLabel="None"
            onChange={(id) => session?.updateSelectedStaticMesh?.({ assetId: id || null })}
          />
        </label>
      ) : null}
      <OwnedMapInspector
        session={session}
        world={world}
        selectedActorIds={selectedActorIds}
        showActorList={false}
      />
    </div>
  );
}
