import { normalizeLensflareDefinition } from '../../lensflare/LensflareDefinition.js';

/**
 * Fields baked onto a Light when applying a Lensflares/ library asset.
 * @param {object} definition
 */
export function lensflareBakePartial(definition) {
  const def = normalizeLensflareDefinition(definition || {});
  return {
    lensflareEnabled: true,
    lensflareAssetId: def.id,
    lensflarePreset: 'soft',
    lensflareElements: def.elements,
    lensflareSpread: def.spread,
  };
}

/**
 * Resolve which lights should receive a viewport lensflare drop.
 * Prefer a light under the cursor; otherwise selected lights.
 * @param {import('../../core/World.js').World|null|undefined} world
 * @param {string|null|undefined} hitActorId
 * @param {string[]} [selectedActorIds]
 * @returns {string[]}
 */
export function lightActorIdsForLensflareDrop(world, hitActorId, selectedActorIds = []) {
  if (!world) return [];
  if (hitActorId) {
    const actor = world.getActor(hitActorId);
    if (actor?.getComponent?.('Light')) return [hitActorId];
  }
  return (selectedActorIds || []).filter((id) => (
    Boolean(world.getActor(id)?.getComponent?.('Light'))
  ));
}
