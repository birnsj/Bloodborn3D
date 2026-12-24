import { buildFaceTextureMenuItems } from './faceTextureMenuItems.js';
import { buildObjectTextureMenuItems } from './objectTextureMenuItems.js';
import {
  promptCreateFolder,
  promptCreateFolderFromSelection,
} from '../promptCreateFolder.js';
import { unparentMenuLabel } from '../outlinerFolderSelection.js';
import {
  buildFolderMoveMenuItems,
  outlinerFolderToReveal,
  selectionMoveRootIds,
} from '../outlinerFolderMenu.js';
import { requestRevealOutlinerFolder } from '../revealOutlinerFolder.js';
import {
  actorSourceAssetId,
  NAVIGATE_TO_ASSET_FOLDER_LABEL,
  OPEN_IN_EXPLORER_LABEL,
  requestRevealAssetFolder,
  requestRevealAssetInExplorer,
} from '../assets/revealAssetFolder.js';
import { resolveActorIdFromWorldHits } from '../../runtime/sceneView/actorPickPreference.js';
import { normalizeSurfacePick, surfacePickKey } from '../surfaceSelection.js';

/**
 * Right-click menu for the Level Editor viewport (edit mode).
 *
 * Moved out of Viewport.jsx unchanged. Everything it needs comes in through `ctx` so the menu always
 * sees the latest editor state: Viewport passes a fresh `ctx` on every render, exactly like the
 * closure it used to be.
 *
 * @param {number} clientX
 * @param {number} clientY
 * @param {object} ctx
 * @param {string} ctx.mode
 * @param {string} [ctx.tool='select'] Active Level tool (`select` = object menu; `surface` = face menu)
 * @param {{ current: any }} ctx.runtimeRef
 * @param {object|null} ctx.world
 * @param {(e: {clientX:number, clientY:number}, opts?: object) => any} ctx.pointerNorm
 * @param {string[]} ctx.selectedActorIds
 * @param {object} ctx.materialDefs
 */
export function openViewportContextMenu(clientX, clientY, ctx) {
  const {
    mode,
    tool = 'select',
    runtimeRef,
    world,
    pointerNorm,
    selectedActorIds,
    selectedSurfaces = [],
    materialDefs,
    selectActor,
    selectActors,
    setSelectedSurface,
    getSelectedSurfaceMaterialId,
    getSelectedSurfaceUv,
    openMaterialEditor,
    fitSelectedSurfaceUv,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    applySelectedMaterialToBrush,
    applySelectedActorUv,
    countSelectedStructuralActors,
    getSelectedActorMaterialId,
    getSelectedActorUv,
    selectedAsset,
    setStatus,
    openContextMenu,
    prompt,
    confirm,
    renameSelected,
    duplicateSelected,
    setSelectedActorFlags,
    reparentSelected,
    createCell,
    createFolderFromSelection,
    createPrefabFromSelection,
    unpackSelectedPrefab,
    deleteSelected,
    deselectAllActors,
  } = ctx;

  if (mode !== 'edit' || !runtimeRef.current?.sceneView || !world) return;
  const fakeEvent = { clientX, clientY };
  const { nx, ny, camera } = pointerNorm(fakeEvent, { activate: true });
  const sceneView = runtimeRef.current.sceneView;
  const cam = camera || sceneView.camera;
  const hits = sceneView.pickWorldHits?.(nx, ny, cam, { includeLightTargets: true }) || [];
  // Actor ops: same as LMB — prefer the room/doorway cutter over whole-level World Solid.
  // Do not jump to a light proxy further along the ray.
  // No hits[0] fallback — that re-selected World Solid after preference correctly returned null.
  const hitActorId = resolveActorIdFromWorldHits(hits, {
    preferLightProxy: false,
    preferSubtractCutters: true,
    world,
  });
  const faceCandidate = sceneView.pickSurface?.(nx, ny, cam) || null;
  // Authored face under the cursor (World Solid on subtractive maps). Keep it even when
  // hitActorId is a coplanar cutter: cutters are pickable and preferred for actor ops,
  // but pickSurface skips editorOnly fills — tying face to actor id dropped Get/Assign
  // Material on every carved wall.
  const surfaceHit = faceCandidate?.actorId && faceCandidate?.surfaceId
    ? faceCandidate
    : null;

  // Surface tool: face pick drives selection and Get/Assign Material & UV.
  // Select (and other tools): object menu only — keep multi-actor selection when the hit
  // actor is already selected; never force a face pick or show face material items.
  // Menu enablement must use that post-pick selection — selectedActorIds here is stale.
  const faceMenuActive = tool === 'surface';
  const hitPick = surfaceHit?.actorId && surfaceHit?.surfaceId
    ? normalizeSurfacePick({
      actorId: surfaceHit.actorId,
      surfaceId: surfaceHit.surfaceId,
      meshUuid: surfaceHit.meshUuid || null,
      faceIndex: surfaceHit.faceIndex,
    })
    : null;
  const hitKey = hitPick ? surfacePickKey(hitPick) : '';
  const multiSurfaces = Array.isArray(selectedSurfaces) ? selectedSurfaces : [];
  const keepMultiSurfaces = Boolean(
    faceMenuActive
      && hitPick && multiSurfaces.length > 1
      && multiSurfaces.some((s) => surfacePickKey(s) === hitKey),
  );
  const objectHitId = hitActorId || hitPick?.actorId || null;
  const hitActorAlreadySelected = Boolean(
    objectHitId && selectedActorIds.includes(objectHitId),
  );
  const keepActorSelection = !faceMenuActive && hitActorAlreadySelected;

  let forcedSingleSelect = false;
  if (faceMenuActive) {
    if (hitPick && keepMultiSurfaces) {
      // Leave the multi-surface set intact so Assign Material / UV hit every face.
    } else if (hitPick) {
      // Face pick first so selectActor's surface-retention sees the new pick.
      // Selecting the actor first used to wipe the face tint.
      setSelectedSurface(hitPick);
      selectActor(hitPick.actorId, { additive: false });
      forcedSingleSelect = true;
    } else if (hitActorId && !selectedActorIds.includes(hitActorId)) {
      selectActor(hitActorId, { additive: false });
      forcedSingleSelect = true;
    }
  } else if (keepActorSelection) {
    // Keep the full object selection for Duplicate / Delete / Prefab.
  } else if (objectHitId) {
    selectActor(objectHitId, { additive: false });
    forcedSingleSelect = true;
  }

  const primaryId = (faceMenuActive ? hitPick?.actorId : null)
    || objectHitId
    || selectedActorIds[selectedActorIds.length - 1]
    || null;
  const primary = primaryId ? world.getActor(primaryId) : null;
  const count = forcedSingleSelect
    ? 1
    : (keepActorSelection || (objectHitId && selectedActorIds.includes(objectHitId))
      ? Math.max(1, selectedActorIds.length)
      : (keepMultiSurfaces
        ? Math.max(1, new Set(multiSurfaces.map((s) => s.actorId)).size)
        : (primary ? 1 : 0)));
  const hasSelection = Boolean(primary);

  const isPrefabInstance = Boolean(primary?.prefab?.instanceId);
  const faceTarget = faceMenuActive && hitPick
    ? { actorId: hitPick.actorId, surfaceId: hitPick.surfaceId }
    : null;
  const faceTargets = keepMultiSurfaces
    ? multiSurfaces.map((s) => ({ actorId: s.actorId, surfaceId: s.surfaceId }))
    : (faceTarget ? [faceTarget] : []);
  const resolveFaceMaterialUvScale = (target) => {
    const matId = getSelectedSurfaceMaterialId(target || faceTarget);
    const def = matId ? materialDefs?.[matId] : null;
    return def?.uvScale || { x: 1, y: 1 };
  };
  const runFaceFit = (axis, label) => {
    const targets = faceTargets.length ? faceTargets : (faceTarget ? [faceTarget] : []);
    let okCount = 0;
    for (const t of targets) {
      const ok = fitSelectedSurfaceUv({
        axis,
        materialUvScale: resolveFaceMaterialUvScale(t),
        surfaceTarget: t,
      });
      if (ok) okCount += 1;
    }
    setStatus(okCount
      ? (targets.length > 1
        ? `${okCount} faces: ${label}`
        : `Face ${targets[0].surfaceId}: ${label}`)
      : `${label} needs a box-brush or column face`);
  };

  const structuralCount = typeof countSelectedStructuralActors === 'function'
    ? countSelectedStructuralActors()
    : 0;
  const textureItems = faceMenuActive
    ? buildFaceTextureMenuItems({
      faceTarget,
      faceTargets,
      getSelectedSurfaceMaterialId,
      getSelectedSurfaceUv,
      openMaterialEditor,
      assignSelectedSurfaceMaterial,
      assignSelectedSurfaceUv,
      resetSelectedSurfaceUv,
      runFaceFit,
      setStatus,
      selectedAsset,
    })
    : buildObjectTextureMenuItems({
      count: structuralCount,
      getSelectedActorMaterialId,
      getSelectedActorUv,
      openMaterialEditor,
      applySelectedMaterialToBrush,
      applySelectedActorUv,
      setStatus,
      selectedAsset,
    });

  openContextMenu({
    clientX,
    clientY,
    items: [
      {
        id: 'focus',
        label: 'Focus Selection',
        shortcut: 'F',
        disabled: !hasSelection,
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('bb:focus-selection'));
        },
      },
      {
        id: 'navigate-asset-folder',
        label: NAVIGATE_TO_ASSET_FOLDER_LABEL,
        disabled: !actorSourceAssetId(primary),
        onSelect: () => requestRevealAssetFolder(actorSourceAssetId(primary)),
      },
      {
        id: 'open-asset-in-explorer',
        label: OPEN_IN_EXPLORER_LABEL,
        disabled: !actorSourceAssetId(primary),
        onSelect: () => requestRevealAssetInExplorer(actorSourceAssetId(primary)),
      },
      {
        id: 'rename',
        label: 'Rename',
        disabled: !hasSelection || count > 1,
        onSelect: async () => {
          if (!primary) return;
          const name = await prompt('Actor name', {
            title: 'Rename',
            initialValue: primary.name || primary.id,
          });
          if (!name || name === primary.name) return;
          renameSelected(name);
          setStatus(`Renamed to “${name}”`);
        },
      },
      {
        id: 'duplicate',
        label: count > 1 ? `Duplicate ${count} Actors` : 'Duplicate',
        shortcut: 'Ctrl+D',
        disabled: !hasSelection,
        onSelect: () => {
          duplicateSelected();
        },
      },
      {
        id: 'hide',
        label: primary?.visible === false ? 'Show' : 'Hide',
        disabled: !hasSelection,
        onSelect: () => {
          if (!primary) return;
          setSelectedActorFlags({ visible: primary.visible === false });
        },
      },
      {
        id: 'lock',
        label: primary?.locked ? 'Unlock' : 'Lock',
        disabled: !hasSelection,
        onSelect: () => {
          if (!primary) return;
          setSelectedActorFlags({ locked: !primary.locked });
        },
      },
      {
        id: 'unparent',
        label: unparentMenuLabel(primary, world),
        disabled: !hasSelection || !primary?.parentId,
        onSelect: () => reparentSelected(null),
      },
      ...textureItems,
      { id: 'sep-folder', separator: true },
      buildFolderMoveMenuItems({
        world,
        rootIds: selectionMoveRootIds(
          forcedSingleSelect && primary
            ? [primary.id]
            : (keepActorSelection || !primary ? selectedActorIds : [primary.id]),
          world,
        ),
        selectActors: selectActors || ((ids) => {
          if (ids?.[0]) selectActor(ids[0]);
        }),
        reparentSelected,
        restoreIds: forcedSingleSelect && primary
          ? [primary.id]
          : [...((keepActorSelection || !primary ? selectedActorIds : [primary.id]) || [])],
      }),
      {
        id: 'add-to-new-folder',
        label: 'Add to New Folder',
        disabled: !hasSelection,
        onSelect: async () => {
          await promptCreateFolderFromSelection(prompt, createFolderFromSelection);
        },
      },
      {
        id: 'navigate-folder',
        label: 'Navigate to Folder',
        disabled: !outlinerFolderToReveal(primary, world),
        onSelect: () => requestRevealOutlinerFolder(outlinerFolderToReveal(primary, world)),
      },
      { id: 'sep-create', separator: true },
      {
        id: 'create-cell',
        label: 'New Folder',
        onSelect: async () => {
          await promptCreateFolder(prompt, createCell);
        },
      },
      {
        id: 'create-prefab',
        label: 'Create Prefab From Selection',
        disabled: !hasSelection,
        onSelect: async () => {
          const name = await prompt('Prefab name', {
            title: 'Create Prefab',
            initialValue: 'Prefab',
          });
          if (!name) return;
          await createPrefabFromSelection(name.trim());
        },
      },
      isPrefabInstance ? {
        id: 'unpack-prefab',
        label: 'Unpack Prefab',
        onSelect: () => unpackSelectedPrefab(),
      } : null,
      { id: 'sep-del', separator: true },
      {
        id: 'delete',
        label: count > 1 ? `Delete ${count} Actors` : 'Delete',
        shortcut: 'Del',
        danger: true,
        disabled: !hasSelection,
        onSelect: async () => {
          if (!hasSelection) return;
          const label = count > 1
            ? `Delete ${count} selected actors?`
            : `Delete “${primary?.name || primaryId}”?`;
          const ok = await confirm(label, {
            title: 'Delete',
            confirmLabel: 'Delete',
            tone: 'warning',
          });
          if (!ok) return;
          deleteSelected();
        },
      },
      { id: 'sep-sel', separator: true },
      {
        id: 'deselect',
        label: 'Deselect All',
        disabled: selectedActorIds.length === 0,
        onSelect: () => deselectAllActors(),
      },
    ],
  });
}
