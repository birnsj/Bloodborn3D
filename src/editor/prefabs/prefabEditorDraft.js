/**
 * Prefab Editor save payload and live child overrides from the current draft.
 * Override rows follow the draft so Reset + Undo stay in sync with Player fields.
 */
import { normalizePrefabDefinition } from '../../prefabs/PrefabDefinition.js';
import {
  applyInstanceEdit,
  isPrefabInstance,
} from '../../prefabs/prefabInstance.js';
import { persistedHealthBlock } from '../../prefabs/healthPrefab.js';
import { prefabDefinitionFromOwnedWorld } from './prefabEditorCapture.js';

export function buildPrefabEditorSaveDefinition({
  raw,
  effective,
  world,
  name,
  weapon,
  health,
  player,
  enemy,
  sockets,
  parentId,
  parentDef,
}) {
  if (!raw) return null;
  const captured = prefabDefinitionFromOwnedWorld(world, {
    ...effective,
    id: raw.id,
    name,
    weapon: weapon || undefined,
    health: persistedHealthBlock(health) || undefined,
    player: player || undefined,
    enemy: enemy || undefined,
    sockets: sockets || [],
  });
  if (!isPrefabInstance(raw) && !parentId) {
    return normalizePrefabDefinition({
      ...captured,
      id: raw.id,
      name,
      parentId: null,
      overrides: {},
      weapon: weapon || undefined,
      health: persistedHealthBlock(health) || undefined,
      player: player || undefined,
      enemy: enemy || undefined,
      sockets: sockets || [],
    });
  }
  const nextEffective = {
    ...effective,
    ...captured,
    id: raw.id,
    name,
    parentId: parentId || raw.parentId,
    weapon: weapon || undefined,
    health: persistedHealthBlock(health) || undefined,
    player: player || undefined,
    enemy: enemy || undefined,
    sockets: sockets || [],
  };
  const instanceBase = normalizePrefabDefinition({
    ...raw,
    id: raw.id,
    name,
    parentId: parentId || raw.parentId,
  });
  const edited = applyInstanceEdit(
    { ...effective, name: effective?.name, parentId: parentId || raw.parentId },
    nextEffective,
    parentDef,
  );
  return normalizePrefabDefinition({
    ...instanceBase,
    overrides: edited.overrides || {},
  });
}
