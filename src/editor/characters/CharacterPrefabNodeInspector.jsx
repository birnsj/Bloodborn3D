import { useEffect, useState } from 'react';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { OwnedMapInspector } from '../ownedMap/OwnedMapInspector.jsx';
import { PrefabSocketInspector } from '../prefabs/PrefabSocketInspector.jsx';
import { isCharacterPrefabSkeletalActor } from '../../characters/characterPrefabMesh.js';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import {
  ensureSkeletonRest,
  skeletonsCompatible,
} from '../../runtime/play/characterPrefabSkeletonFollow.js';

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

function useSkeletalExtraCompatibility({
  enabled,
  bodyMeshAssetId,
  extraMeshAssetId,
  getMeshUrl,
}) {
  const requestKey = enabled && bodyMeshAssetId && extraMeshAssetId
    ? `${bodyMeshAssetId}|${extraMeshAssetId}`
    : '';
  const [result, setResult] = useState({ key: '', incompatible: false });
  useEffect(() => {
    let cancelled = false;
    if (!requestKey || typeof getMeshUrl !== 'function') return undefined;
    const bodyUrl = getMeshUrl(bodyMeshAssetId);
    const extraUrl = getMeshUrl(extraMeshAssetId);
    if (!bodyUrl || !extraUrl) return undefined;
    void (async () => {
      let body = null;
      let extra = null;
      try {
        [body, extra] = await Promise.all([
          cloneLoadedMesh(bodyUrl),
          cloneLoadedMesh(extraUrl),
        ]);
        if (cancelled) return;
        const ok = skeletonsCompatible(
          ensureSkeletonRest(body?.root),
          ensureSkeletonRest(extra?.root),
        );
        setResult({ key: requestKey, incompatible: !ok });
      } catch {
        if (!cancelled) setResult({ key: requestKey, incompatible: false });
      } finally {
        if (body?.root) disposeObjectTree(body.root);
        if (extra?.root) disposeObjectTree(extra.root);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestKey, bodyMeshAssetId, extraMeshAssetId, getMeshUrl]);
  return Boolean(requestKey) && result.key === requestKey && result.incompatible;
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
  bodyMeshAssetId = null,
  getMeshUrl = null,
  disabled = false,
  onChangeSocket = null,
}) {
  const socket = selectedSocketId
    ? (sockets || []).find((entry) => entry.id === selectedSocketId) || null
    : null;
  const selected = !socket && selectedActorIds?.[0] && world
    ? world.getActor(selectedActorIds[0])
    : null;
  const mesh = selected?.getComponent?.('StaticMesh') || null;
  const skeletal = Boolean(selected && isCharacterPrefabSkeletalActor(selected));
  const incompatible = useSkeletalExtraCompatibility({
    enabled: skeletal && Boolean(mesh?.assetId),
    bodyMeshAssetId,
    extraMeshAssetId: mesh?.assetId || null,
    getMeshUrl,
  });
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
  if (!selected) return null;
  return (
    <div>
      {mesh ? (
        <label className="bb-field" {...helpProps('characters.prefabMeshAsset')}>
          <span className="bb-field-caption">
            {skeletal ? 'Skeletal mesh' : 'Static mesh'}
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
      {skeletal && incompatible ? (
        <p className="bb-muted is-bad">
          This skeletal mesh is not compatible with the character body. It stays in bind pose.
        </p>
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
