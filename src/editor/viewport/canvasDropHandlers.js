import { findAsset } from '../../assets/AssetRegistry.js';
import {
  ASSET_DRAG_MIME_MATERIAL,
  ASSET_DRAG_MIME_LENSFLARE,
  ASSET_DRAG_MIME_PARTICLE,
  ASSET_DRAG_MIME_TEXTURE,
} from '../../assets/assetCatalog.js';
import { PROJECT_ART_ITEMS_DRAG_MIME } from '../projectArt/projectArtDrag.js';
import { lensflareBakePartial, lightActorIdsForLensflareDrop } from '../lensflare/applyLensflareAsset.js';
import { CREATE_DRAG_MIME, parseCreateDragPayload } from '../creation/creationTools.js';
import { commitCreatePlacement } from '../creation/commitCreatePlacement.js';
import { clearLiveAssetDrag, peekLiveAssetDrag } from '../assets/browser/assetDrag.js';

/** Content Browser kinds the generic viewport drop may place as scene actors. */
const VIEWPORT_PLACEABLE_ASSET_KINDS = new Set(['mesh', 'prefab']);

/**
 * Drag-and-drop onto the Level Editor viewport canvas: creation-toolbar drags, Content Browser assets,
 * materials and lensflares. Shows the placement ghost while dragging and commits on drop.
 *
 * Moved out of Viewport.jsx unchanged. Viewport builds this fresh on every render and passes the live
 * editor state in `ctx`, so the handlers see the same values they saw as closures.
 *
 * @param {object} ctx editor state, refs and callbacks from Viewport (see destructuring below)
 * @returns {{ onCanvasDragOver, onCanvasDrop, onCanvasDragLeave }}
 */
export function createCanvasDropHandlers(ctx) {
  const {
    mode,
    tool,
    dragMime,
    registry,
    world,
    gridSize,
    gridSnap,
    runtimeRef,
    placeSessionRef,
    selectedActorIds,
    pointerNorm,
    clearPlacementSession,
    resolveSurfacePose,
    updatePlacementPreview,
    setTool,
    setStatus,
    selectActor,
    setSelectedSurface,
    assignSelectedSurfaceMaterial,
    applySelectedMaterialToBrush,
    getLensflareDefinition,
    updateSelectedLight,
    createBrushAtBounds,
    placeLight,
    placeEnvironment,
    placeParticleEmitter,
    placeNpcCharacter,
    placePrimitiveMesh,
    placePlayerSpawn,
    createCell,
    placeMeshAsset,
    placePrefabAsset,
    prompt,
  } = ctx;

  const onCanvasDragOver = (e) => {
    if (mode !== 'edit') return;
    const types = [...e.dataTransfer.types];
    const isCreate = types.includes(CREATE_DRAG_MIME);
    const isMaterial = types.includes(ASSET_DRAG_MIME_MATERIAL);
    const isLensflare = types.includes(ASSET_DRAG_MIME_LENSFLARE);
    const isParticle = types.includes(ASSET_DRAG_MIME_PARTICLE);
    const isTexture = types.includes(ASSET_DRAG_MIME_TEXTURE);
    const isProjectArt = types.includes(PROJECT_ART_ITEMS_DRAG_MIME);
    const isAsset = types.includes(dragMime) || types.includes('text/plain');
    // Textures and Project Art images are not scene actors. Leave the drop to
    // other handlers (Project Art opens a preview) and skip the placement ghost.
    if (isTexture || isProjectArt) {
      clearPlacementSession();
      return;
    }
    if (!isCreate && !isAsset && !isMaterial && !isLensflare && !isParticle) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';

    const { nx, ny, camera } = pointerNorm(e, { activate: false });
    let payload = placeSessionRef.current?.payload || null;
    if (isCreate && !payload) {
      // Browser may not expose data until drop; use a generic upright preview.
      payload = { placement: 'upright', placeKind: 'prop' };
    }
    if ((isAsset || isMaterial || isLensflare || isParticle) && !isCreate) {
      // Materials / lensflares paint onto a target — no mesh placement ghost.
      // Particles place an emitter (ghost shown). Kind MIME is readable during dragover.
      if (isMaterial || isLensflare) {
        clearPlacementSession();
        return;
      }
      if (isParticle) {
        payload = { placement: 'upright', placeKind: 'particleEmitter' };
      } else {
        const live = peekLiveAssetDrag();
        let kind = live?.kind || null;
        let assetId = live?.id || null;
        let label = live?.name || null;
        try {
          const raw = e.dataTransfer.getData(dragMime) || '';
          if (raw) {
            const parsed = JSON.parse(raw);
            kind = parsed?.kind || parsed?.type || kind;
            assetId = parsed?.id || assetId;
            label = parsed?.name || label;
          }
        } catch {
          /* dragover often hides getData */
        }
        if (kind === 'material' || kind === 'lensflare') {
          clearPlacementSession();
          return;
        }
        if (kind === 'particle') {
          payload = { placement: 'upright', placeKind: 'particleEmitter' };
        } else {
          payload = {
            placement: 'upright',
            action: 'asset',
            assetId,
            assetKind: kind,
            label,
          };
        }
      }
    }
    const pose = resolveSurfacePose(
      nx,
      ny,
      payload,
      placeSessionRef.current?.candidateIndex || 0,
      camera,
    );
    placeSessionRef.current = {
      ...(placeSessionRef.current || {}),
      payload: placeSessionRef.current?.payload || payload,
      lastNx: nx,
      lastNy: ny,
      pose,
      dragging: true,
      candidateIndex: placeSessionRef.current?.candidateIndex || 0,
    };
    updatePlacementPreview(pose, payload);
  };

  const onCanvasDrop = async (e) => {
    if (mode !== 'edit' || !runtimeRef.current) return;
    e.preventDefault();
    clearLiveAssetDrag();
    const { nx, ny, camera } = pointerNorm(e);

    // Creation toolbar drag (custom MIME, text/plain backup, or live session).
    const createRaw = e.dataTransfer.getData(CREATE_DRAG_MIME)
      || e.dataTransfer.getData('text/plain')
      || '';
    let createPayload = parseCreateDragPayload(createRaw);
    if (
      !createPayload
      && placeSessionRef.current?.dragging
      && placeSessionRef.current?.payload?.toolId
    ) {
      createPayload = placeSessionRef.current.payload;
    }
    const isCreateDrop = Boolean(
      createPayload
      && (createPayload.action === 'mode'
        || createPayload.placeKind
        || createPayload.action === 'asset'
        || createPayload.assetId),
    );
    if (isCreateDrop) {
      const pose = resolveSurfacePose(
        nx,
        ny,
        createPayload,
        placeSessionRef.current?.candidateIndex || 0,
        camera,
      );
      clearPlacementSession();
      if (!pose.valid) return;
      await commitCreatePlacement(createPayload, pose, {
        createBrushAtBounds,
        placeLight,
        placeEnvironment,
        placeParticleEmitter,
        placeNpcCharacter,
        placePrimitiveMesh,
        placePlayerSpawn,
        createCell,
        placeMeshAsset,
        placePrefabAsset,
        gridSize,
        gridSnap,
      });
      if (createPayload.action === 'mode') setTool('select');
      return;
    }

    // Content Browser asset drag
    let payload = null;
    try {
      payload = JSON.parse(e.dataTransfer.getData(dragMime) || 'null');
    } catch {
      payload = null;
    }
    const id = payload?.id || e.dataTransfer.getData('text/plain');
    if (!id) {
      clearPlacementSession();
      return;
    }
    const entry = findAsset(registry, id);
    const kind = payload?.kind || payload?.type || entry?.kind;
    if (kind === 'material') {
      clearPlacementSession();
      const sceneView = runtimeRef.current?.sceneView;
      const hit = sceneView?.pickSurface?.(nx, ny, camera);
      // Surface tool paints the hit poly. Select (and other object tools) dress
      // the whole actor so every face picks up the dropped material.
      if (tool === 'surface' && hit?.actorId && hit?.surfaceId) {
        setSelectedSurface({
          actorId: hit.actorId,
          surfaceId: hit.surfaceId,
          meshUuid: hit.meshUuid || null,
          faceIndex: hit.faceIndex,
        });
        selectActor(hit.actorId);
        assignSelectedSurfaceMaterial(id, hit);
        setStatus(`Applied material to ${hit.surfaceId}`);
        return;
      }
      // Surface picks skip modular pieces, so a drop onto one would dress what is behind it.
      const frontId = sceneView?.pickActorId?.(nx, ny, camera) || null;
      if (frontId && world?.getActor(frontId)?.getComponent('ModularPiece')) {
        selectActor(frontId);
        applySelectedMaterialToBrush(id);
        setStatus('Applied material to modular piece');
        return;
      }
      if (hit?.actorId) {
        selectActor(hit.actorId);
        applySelectedMaterialToBrush(id);
        setStatus('Applied material to object');
        return;
      }
      if (selectedActorIds.length > 0) {
        applySelectedMaterialToBrush(id);
        setStatus('Applied material to selection');
      }
      return;
    }

    if (kind === 'lensflare') {
      clearPlacementSession();
      const sceneView = runtimeRef.current?.sceneView;
      const hitActorId = sceneView?.pickActorId?.(nx, ny, camera) || null;
      const targets = lightActorIdsForLensflareDrop(world, hitActorId, selectedActorIds);
      if (!targets.length) {
        setStatus('Drop a lensflare onto a light, or select a light first.');
        return;
      }
      try {
        const def = await getLensflareDefinition?.(id);
        if (!def?.elements?.length) {
          setStatus(`Could not load lensflare “${id}”.`);
          return;
        }
        const partial = lensflareBakePartial(def);
        for (const actorId of targets) {
          selectActor(actorId);
          updateSelectedLight(partial, { label: `Apply lensflare ${def.name || def.id}` });
        }
        setStatus(`Applied “${def.name || def.id}” to ${targets.length} light(s).`);
      } catch (err) {
        setStatus(`Lensflare drop failed: ${err?.message || err}`);
      }
      return;
    }

    if (kind === 'skybox') {
      // Level editor: sets the single Skybox actor. Sky scene editor: sets World Settings sky
      // (no actor — nesting is refused). Off-surface drops fall back to the origin for actors.
      clearPlacementSession();
      const skyPayload = { placement: 'free', placeKind: 'environment', envType: 'skybox', skyboxAssetId: id };
      const hit = resolveSurfacePose(nx, ny, skyPayload, 0, camera);
      const pose = hit?.valid ? hit : { valid: true, position: { x: 0, y: 0, z: 0 } };
      await commitCreatePlacement(skyPayload, pose, {
        createBrushAtBounds,
        placeLight,
        placeEnvironment,
        placeParticleEmitter,
        placeNpcCharacter,
        placePrimitiveMesh,
        placePlayerSpawn,
        createCell,
        placeMeshAsset,
        placePrefabAsset,
        gridSize,
        prompt,
        gridSnap,
      });
      return;
    }

    if (kind === 'particle') {
      clearPlacementSession();
      const fxPayload = {
        placement: 'upright',
        placeKind: 'particleEmitter',
        particleAssetId: id,
        label: payload?.name || entry?.name || 'Particle Emitter',
      };
      const pose = resolveSurfacePose(nx, ny, fxPayload, 0, camera);
      if (!pose.valid) return;
      await commitCreatePlacement(fxPayload, pose, {
        createBrushAtBounds,
        placeLight,
        placeEnvironment,
        placeParticleEmitter,
        placeNpcCharacter,
        placePrimitiveMesh,
        placePlayerSpawn,
        createCell,
        placeMeshAsset,
        placePrefabAsset,
        gridSize,
        prompt,
        gridSnap,
      });
      return;
    }

    // Textures, audio, video, and other non-placeable kinds used to fall through
    // to placeMeshAsset and show as a missing-mesh box. Only mesh and prefab place.
    if (!VIEWPORT_PLACEABLE_ASSET_KINDS.has(kind)) {
      clearPlacementSession();
      return;
    }

    const placePayload = {
      action: 'asset',
      assetId: id,
      assetKind: kind,
      label: payload?.name || entry?.name || id,
      placement: 'upright',
    };
    const pose = resolveSurfacePose(nx, ny, placePayload, 0, camera);
    clearPlacementSession();
    if (!pose.valid) return;
    await commitCreatePlacement(placePayload, pose, {
      createBrushAtBounds,
      placeLight,
      placeEnvironment,
      placeParticleEmitter,
      placeNpcCharacter,
      placePrimitiveMesh,
      placePlayerSpawn,
      createCell,
      placeMeshAsset,
      placePrefabAsset,
      gridSize,
      prompt,
      gridSnap,
    });
  };

  const onCanvasDragLeave = () => {
    if (placeSessionRef.current?.dragging && !placeSessionRef.current?.armed) {
      clearPlacementSession();
    }
  };

  return { onCanvasDragOver, onCanvasDrop, onCanvasDragLeave };
}
