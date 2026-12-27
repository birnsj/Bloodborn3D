import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { computePlacePose, selectPlacementHit } from '../creation/surfacePlacement.js';
import { previewBoundsForPayload, previewSizeForPayload } from '../creation/commitCreatePlacement.js';
import {
  skyPreviewPlaceableFromDataTransfer,
  dataTransferHasSkyPreviewDrop,
} from './skyboxPreviewDrop.js';
import { peekLiveAssetDrag } from '../assets/browser/assetDrag.js';

/** @type {{ resolvePoseFromEvent: Function, clearGhost: Function, hasView: Function }|null} */
let bridge = null;

export function setSkyScenePreviewBridge(api) {
  bridge = api || null;
}

export function getSkyScenePreviewBridge() {
  return bridge;
}

/**
 * True when the drag can place a mesh/prefab into the sky scene (not a sky look drop).
 * During dragover, kind MIME for mesh/prefab is only on ASSET_DRAG_MIME.
 */
export function dataTransferHasSkyScenePlaceable(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME);
}

/**
 * Surface pose for placing into a sky-scene SceneView (construction plane if empty).
 */
export function resolveSkySceneSurfacePose(
  sceneView,
  nx,
  ny,
  camera,
  payload = { placement: 'upright' },
  { gridSize = 25, gridSnap = true, candidateIndex = 0 } = {},
) {
  if (!sceneView) return { valid: false, position: null, reason: 'No view' };
  const cam = camera || sceneView.camera;
  const placement = payload?.placement || 'upright';
  const hits = sceneView.pickWorldHits?.(nx, ny, cam) || [];
  const { hit, candidates, index } = selectPlacementHit(hits, { placement, candidateIndex });
  if (!hit) {
    const plane = sceneView.pickConstructionPoint?.(nx, ny, 0, cam);
    if (!plane) return { valid: false, position: null, reason: 'No surface', candidates: [] };
    const pose = computePlacePose(
      { point: plane, normal: { x: 0, y: 1, z: 0 }, surfaceKind: 'support' },
      { placement, gridSize, gridSnap, halfHeight: 0, lightLift: 0 },
    );
    return { ...pose, candidates: [], index: 0 };
  }
  const pose = computePlacePose(hit, {
    placement,
    gridSize,
    gridSnap,
    halfHeight: 0,
    lightLift: 0,
  });
  return { ...pose, candidates, index };
}

export function updateSkyScenePlacementGhost(sceneView, pose, payload, gridSize = 25, gridSnap = true) {
  if (!sceneView?.setPlacementPreview) return;
  if (!pose?.position) {
    sceneView.setPlacementPreview(null);
    return;
  }
  const bounds = previewBoundsForPayload(payload, pose.position, gridSize);
  const live = peekLiveAssetDrag();
  const meshAssetId = payload?.assetKind === 'mesh'
    ? payload.assetId
    : (live?.kind === 'mesh' ? live.id : null);
  sceneView.setPlacementPreview({
    position: pose.position,
    size: previewSizeForPayload(payload, gridSize),
    valid: pose.valid !== false,
    normal: pose.normal,
    rotation: pose.rotation,
    gridSnap,
    kind: bounds?.kind || null,
    min: bounds?.min || null,
    max: bounds?.max || null,
    gridSize,
    meshAssetId,
  });
}

export function clearSkyScenePlacementGhost(sceneView) {
  sceneView?.setPlacementPreview?.(null);
}

/**
 * @returns {{ assetId: string, assetKind: string, label: string, entry: object, payload: object }|null|{ error: string }}
 */
export function skyScenePlaceableFromDataTransfer(dataTransfer, registry) {
  const placeable = skyPreviewPlaceableFromDataTransfer(dataTransfer, registry);
  if (!placeable || placeable.error) return placeable;
  return {
    ...placeable,
    payload: {
      action: 'asset',
      assetId: placeable.assetId,
      assetKind: placeable.assetKind,
      label: placeable.label,
      placement: 'upright',
    },
  };
}

export { dataTransferHasSkyPreviewDrop };
