import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';
import { computePlacePose, selectPlacementHit } from '../creation/surfacePlacement.js';
import { previewBoundsForPayload, previewSizeForPayload } from '../creation/commitCreatePlacement.js';
import { peekLiveAssetDrag } from '../assets/browser/assetDrag.js';

/** Asset kinds that drop onto an owned-map viewport. */
export const OWNED_MAP_PLACEABLE_KINDS = Object.freeze(['mesh', 'prefab', 'particle']);

export const OWNED_MAP_FALLBACK_POSE = Object.freeze({
  valid: true,
  position: Object.freeze({ x: 0, y: 50, z: 0 }),
  rotation: Object.freeze({ x: 0, y: 0, z: 0 }),
});

/** True when an Asset Viewer drag may place onto an owned map. Kind is unreadable during dragover. */
export function dataTransferHasOwnedMapDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME);
}

/**
 * Resolve a mesh, prefab, or particle FX drop onto an owned map.
 * `ignoreKinds` return null so the caller or a parent can handle them.
 * @returns {{ action: 'place', assetKind: string, assetId: string, label: string, entry: object } | { error: string } | null}
 */
export function ownedMapDropFromDataTransfer(dataTransfer, registry, { targetLabel = 'map', ignoreKinds = [] } = {}) {
  if (!dataTransfer || !registry) return null;
  let payload = null;
  try {
    const raw = dataTransfer.getData(ASSET_DRAG_MIME);
    if (raw) payload = JSON.parse(raw);
  } catch {
    payload = null;
  }
  const id = String(payload?.id || dataTransfer.getData('text/plain') || '').trim();
  if (!id) return null;
  const entry = findAsset(registry, id);
  const kind = payload?.kind || payload?.type || entry?.kind;
  if (!OWNED_MAP_PLACEABLE_KINDS.includes(kind)) {
    if (ignoreKinds.includes(kind)) return null;
    return { error: `Drop a mesh, prefab, or particle FX onto the ${targetLabel} (got ${kind || 'unknown'}).` };
  }
  if (!entry || entry.kind !== kind) {
    const label = kind === 'prefab' ? 'Prefab' : kind === 'particle' ? 'Particle' : 'Mesh';
    return { error: `${label} “${id}” was not found.` };
  }
  return {
    action: 'place',
    assetKind: kind,
    assetId: id,
    label: payload?.name || entry.name || id,
    entry,
  };
}

/**
 * Place a resolved drop on an owned-map session. Prefab instances are resolved through their parent.
 * `checkPrefab` may return a refusal message before a prefab is placed.
 * @returns {Promise<{ placed: object|null, refused?: string }>}
 */
export async function placeOwnedMapDrop({
  session,
  drop,
  pose,
  gridSize,
  gridSnap,
  getPrefabDefinition,
  checkPrefab,
}) {
  const options = { snapY: false, rotation: pose.rotation };
  if (gridSize != null) options.gridSize = gridSize;
  if (gridSnap != null) options.gridSnap = gridSnap;
  if (drop.assetKind === 'prefab') {
    const refused = checkPrefab ? await checkPrefab(drop.assetId, getPrefabDefinition) : null;
    if (refused) return { placed: null, refused };
    const raw = await getPrefabDefinition?.(drop.assetId);
    let definition = raw;
    if (raw?.parentId) {
      const parent = await getPrefabDefinition?.(raw.parentId);
      definition = resolvePrefabInstance(raw, parent).definition || raw;
    }
    return { placed: await session.placePrefabAsset(definition, pose.position, options) };
  }
  if (drop.assetKind === 'particle') {
    return { placed: session.placeParticleAsset(drop.entry, pose.position, options) };
  }
  return { placed: session.placeMeshAsset(drop.entry, pose.position, options) };
}

/**
 * Surface pose for placing into an owned-map SceneView (construction plane if empty).
 */
export function resolveOwnedMapSurfacePose(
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

export function updateOwnedMapPlacementGhost(sceneView, pose, payload, gridSize = 25, gridSnap = true) {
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

export function clearOwnedMapPlacementGhost(sceneView) {
  sceneView?.setPlacementPreview?.(null);
}
