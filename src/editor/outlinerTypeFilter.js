/**
 * Scene Outliner type filter. One row per actor object type in the level.
 */

export const OUTLINER_TYPE_FILTERS = Object.freeze([
  { id: 'Brush', label: 'Brush' },
  { id: 'ConvexBrush', label: 'Convex Brush' },
  { id: 'Ramp', label: 'Ramp' },
  { id: 'Stair', label: 'Stair' },
  { id: 'Column', label: 'Column' },
  { id: 'Arch', label: 'Arch' },
  { id: 'CurvedWall', label: 'Curved Wall' },
  { id: 'ModularPiece', label: 'Modular Piece' },
  { id: 'StaticMesh', label: 'Static Mesh' },
  { id: 'PrimitiveMesh', label: 'Primitive Mesh' },
  { id: 'Light', label: 'Light' },
  { id: 'Environment', label: 'Environment' },
  { id: 'PlayerSpawn', label: 'Player Spawn' },
  { id: 'ParticleEmitter', label: 'Particle Emitter' },
  { id: 'NpcCharacter', label: 'Character' },
  { id: 'Cell', label: 'Folder' },
  { id: 'Prefab', label: 'Prefab' },
]);

export const OUTLINER_TYPE_FILTER_IDS = Object.freeze(OUTLINER_TYPE_FILTERS.map((row) => row.id));

export function outlinerActorTypeId(actor) {
  if (!actor) return '';
  if (actor.prefab?.prefabId) return 'Prefab';
  return actor.components?.[0]?.type || '';
}

export function allOutlinerTypesEnabled(enabledIds) {
  if (!enabledIds) return true;
  return OUTLINER_TYPE_FILTER_IDS.every((id) => enabledIds.has(id));
}

export function actorMatchesTypeFilter(actor, enabledIds) {
  if (allOutlinerTypesEnabled(enabledIds)) return true;
  const id = outlinerActorTypeId(actor);
  if (enabledIds.has(id)) return true;
  // Unknown component types stay visible until the designer adds a row for them.
  return Boolean(id) && !OUTLINER_TYPE_FILTER_IDS.includes(id);
}
