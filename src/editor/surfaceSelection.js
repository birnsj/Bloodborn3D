/**
 * Surface-selection validity helpers (stale-selection defect fix).
 *
 * Actor material assignment must not redirect to a surface pick unless the
 * Surface tool is active and the pick still matches a live selected actor.
 *
 * Multi-surface: Shift+click toggles faces (Ctrl+move is camera orbit); RMB face
 * actions apply to the whole selectedSurfaces list when the clicked face is in it.
 */

/** Stable key for one face pick (meshUuid distinguishes World Solid panels). */
export function surfacePickKey(pick) {
  if (!pick?.actorId || !pick?.surfaceId) return '';
  return `${pick.actorId}\0${pick.surfaceId}\0${pick.meshUuid || ''}`;
}

export function normalizeSurfacePick(next) {
  if (!next?.actorId || !next?.surfaceId) return null;
  const out = { actorId: String(next.actorId), surfaceId: String(next.surfaceId) };
  if (next.meshUuid) out.meshUuid = String(next.meshUuid);
  if (Number.isFinite(next.faceIndex)) out.faceIndex = next.faceIndex;
  return out;
}

export function normalizeSurfacePickList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const pick = normalizeSurfacePick(raw);
    if (!pick) continue;
    const key = surfacePickKey(pick);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pick);
  }
  return out;
}

/**
 * Replace or toggle a surface in the multi-select list.
 * @returns {{ surfaces: object[], primary: object|null }}
 */
export function nextSurfaceSelection(prevList, nextPick, { additive = false } = {}) {
  const pick = normalizeSurfacePick(nextPick);
  const prev = normalizeSurfacePickList(prevList);
  if (!additive) {
    const surfaces = pick ? [pick] : [];
    return { surfaces, primary: pick };
  }
  if (!pick) return { surfaces: prev, primary: prev[prev.length - 1] || null };
  const key = surfacePickKey(pick);
  const idx = prev.findIndex((s) => surfacePickKey(s) === key);
  let surfaces;
  if (idx >= 0) {
    surfaces = prev.filter((_, i) => i !== idx);
  } else {
    surfaces = [...prev, pick];
  }
  return {
    surfaces,
    primary: surfaces[surfaces.length - 1] || null,
  };
}

/**
 * @param {{
 *   tool: string,
 *   selectedSurface: { actorId: string, surfaceId: string } | null | undefined,
 *   selectedActorIds: string[],
 *   world?: { getActor: (id: string) => unknown } | null,
 * }} args
 */
export function shouldApplyMaterialToSurface({
  tool,
  selectedSurface,
  selectedActorIds,
  world = null,
}) {
  if (tool !== 'surface') return false;
  if (!selectedSurface?.actorId || !selectedSurface?.surfaceId) return false;
  if (!Array.isArray(selectedActorIds) || !selectedActorIds.includes(selectedSurface.actorId)) {
    return false;
  }
  if (world && !world.getActor(selectedSurface.actorId)) return false;
  return true;
}

/**
 * Keep or drop a surface pick after actor selection / world membership changes.
 * @returns {{ actorId: string, surfaceId: string } | null}
 */
export function nextSelectedSurfaceAfterActorChange(prev, nextActorIds, world = null) {
  if (!prev?.actorId || !prev?.surfaceId) return null;
  if (!Array.isArray(nextActorIds) || !nextActorIds.includes(prev.actorId)) return null;
  if (world && !world.getActor(prev.actorId)) return null;
  return prev;
}

/**
 * Filter a multi-surface list when actor selection / world membership changes.
 * @returns {object[]}
 */
export function nextSelectedSurfacesAfterActorChange(prevList, nextActorIds, world = null) {
  return normalizeSurfacePickList(prevList).filter((s) => {
    if (!Array.isArray(nextActorIds) || !nextActorIds.includes(s.actorId)) return false;
    if (world && !world.getActor(s.actorId)) return false;
    return true;
  });
}

/** True when the active tool should retain a surface pick in Details. */
export function toolKeepsSurfaceSelection(tool) {
  return tool === 'surface' || tool === 'align' || tool === 'uv';
}
