/**
 * Resolve PlayerSpawn possession for Play and the standalone player.
 * A Player prefab owns Controller, Character, Health and starting Weapon.
 * With no Player prefab, the existing Character / world controller path is unchanged.
 */

import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';
import { PISTOL_PREFAB_ID } from '../../prefabs/weaponPrefab.js';

export const PLAYER_HEALTH_INSTANCE_ID = 'player';

async function loadDoc(loader, id) {
  if (!id || typeof loader !== 'function') return null;
  try {
    return await loader(id);
  } catch {
    return null;
  }
}

export async function loadResolvedPrefabDefinition(id, getPrefabDefinition, missingLabel = 'Player prefab') {
  const raw = await loadDoc(getPrefabDefinition, id);
  if (!raw) {
    return { definition: null, diagnostics: [`${missingLabel} "${id}" was not found.`] };
  }
  if (!raw.parentId) return { definition: raw, diagnostics: [] };
  const parent = await loadDoc(getPrefabDefinition, raw.parentId);
  const resolved = resolvePrefabInstance(raw, parent);
  return {
    definition: resolved.definition || raw,
    diagnostics: (resolved.diagnostics || []).map((row) => row.message).filter(Boolean),
  };
}

async function loadLegacyPossession({ spawnComp, world, resolveCharacter, resolveController }) {
  let characterDoc = null;
  const characterId = spawnComp?.characterId;
  if (characterId) characterDoc = await loadDoc(resolveCharacter, characterId);
  let controllerDoc = null;
  if (!characterDoc && typeof resolveController === 'function') {
    const mode = world?.play?.controller;
    const assetId = world?.play?.controllerAssetId;
    for (const key of assetId ? [assetId, mode] : [mode]) {
      controllerDoc = await loadDoc(resolveController, key);
      if (controllerDoc) break;
    }
  }
  return {
    mode: 'legacy',
    controllerOwnsPlay: false,
    characterDoc,
    controllerDoc,
    playerDef: null,
    playerPrefabId: null,
    startingWeaponPrefabId: PISTOL_PREFAB_ID,
    healthPrefabId: null,
    diagnostics: [],
  };
}

/**
 * @returns {Promise<{
 *   mode: 'legacy'|'playerPrefab',
 *   controllerOwnsPlay: boolean,
 *   characterDoc: object|null,
 *   controllerDoc: object|null,
 *   playerDef: object|null,
 *   playerPrefabId: string|null,
 *   startingWeaponPrefabId: string|null,
 *   healthPrefabId: string|null,
 *   diagnostics: string[],
 * }>}
 */
export async function resolvePlayPlayerPossession({
  spawnComp = null,
  world = null,
  getPrefabDefinition = null,
  resolveCharacter = null,
  resolveController = null,
} = {}) {
  const playerPrefabId = spawnComp?.playerPrefabId || null;
  if (!playerPrefabId) {
    return loadLegacyPossession({ spawnComp, world, resolveCharacter, resolveController });
  }

  const diagnostics = [];
  const loaded = await loadResolvedPrefabDefinition(playerPrefabId, getPrefabDefinition);
  diagnostics.push(...loaded.diagnostics);
  const playerDef = loaded.definition;
  if (!playerDef?.player) {
    diagnostics.push(
      playerDef
        ? `Prefab "${playerPrefabId}" has no Player block; using spawn Character and level defaults.`
        : `Player prefab "${playerPrefabId}" could not be used; using spawn Character and level defaults.`,
    );
    const legacy = await loadLegacyPossession({ spawnComp, world, resolveCharacter, resolveController });
    return { ...legacy, diagnostics: [...diagnostics, ...legacy.diagnostics] };
  }

  const player = playerDef.player;
  let controllerDoc = null;
  if (player.controllerAssetId) {
    controllerDoc = await loadDoc(resolveController, player.controllerAssetId);
    if (!controllerDoc) {
      diagnostics.push(`Player controller "${player.controllerAssetId}" was not found.`);
    }
  } else {
    diagnostics.push(`Player prefab "${playerPrefabId}" has no Controller.`);
  }
  if (!controllerDoc && typeof resolveController === 'function') {
    const mode = controllerDoc?.controllerId || world?.play?.controller;
    controllerDoc = await loadDoc(resolveController, mode);
  }

  let characterDoc = null;
  if (player.characterId) {
    characterDoc = await loadDoc(resolveCharacter, player.characterId);
    if (!characterDoc) {
      diagnostics.push(`Player character "${player.characterId}" was not found.`);
    }
  }

  let startingWeaponPrefabId = player.startingWeaponPrefabId || null;
  if (startingWeaponPrefabId) {
    const weapon = await loadResolvedPrefabDefinition(startingWeaponPrefabId, getPrefabDefinition, 'Starting weapon');
    if (!weapon.definition?.weapon) {
      diagnostics.push(`Starting weapon "${startingWeaponPrefabId}" was not found.`);
    }
  } else {
    diagnostics.push(`Player prefab "${playerPrefabId}" has no starting Weapon.`);
  }

  return {
    mode: 'playerPrefab',
    controllerOwnsPlay: true,
    characterDoc,
    controllerDoc,
    playerDef,
    playerPrefabId,
    startingWeaponPrefabId,
    healthPrefabId: playerDef.health ? playerPrefabId : null,
    diagnostics,
  };
}
