/**
 * Engine-neutral Controller draft helpers. Play and pawn stay on the Controller
 * document; Character Prefab data is not part of this snapshot.
 */

import { normalizePlayControllerDefinition } from '../../assets/playControllerAssets.js';
import { normalizePlayerPawnHierarchy } from '../../characters/playerPawnHierarchy.js';
import { mergeWorldPlay } from '../../core/worldPlay.js';

export function cloneControllerDraft(doc) {
  return doc ? normalizePlayControllerDefinition(structuredClone(doc)) : null;
}

export function controllerDraftSnapshot(doc) {
  if (!doc) return null;
  return {
    play: mergeWorldPlay(doc.play, {}),
    pawn: normalizePlayerPawnHierarchy(doc.pawn),
  };
}

export function controllerDraftEquals(a, b) {
  return JSON.stringify(controllerDraftSnapshot(a)) === JSON.stringify(controllerDraftSnapshot(b));
}

export function applyControllerDraftPatch(doc, patch = {}) {
  if (!doc) return null;
  const next = { ...doc };
  if (patch.play) next.play = mergeWorldPlay(doc.play, patch.play);
  if (patch.pawn) next.pawn = normalizePlayerPawnHierarchy(patch.pawn);
  if (patch.name != null) next.name = String(patch.name);
  return normalizePlayControllerDefinition(next);
}
