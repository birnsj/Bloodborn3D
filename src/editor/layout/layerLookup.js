import { normalizeAuthoringLayersState, resolveAuthoringLayerId } from '../../core/authoringLayers.js';

/** Resolve layer color for Outliner chips. */
export function layerColorForActor(actor, world) {
  const state = normalizeAuthoringLayersState(world?.authoringLayers, { seedIfEmpty: true });
  const id = resolveAuthoringLayerId(state, actor?.authoringLayerId);
  return state.layers.find((l) => l.id === id)?.color || '#888888';
}

export function layerNameForActor(actor, world) {
  const state = normalizeAuthoringLayersState(world?.authoringLayers, { seedIfEmpty: true });
  const id = resolveAuthoringLayerId(state, actor?.authoringLayerId);
  return state.layers.find((l) => l.id === id)?.name || 'Layer';
}
