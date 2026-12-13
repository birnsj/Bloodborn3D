/**
 * Count how many structural slots reference a material asset id.
 * Used to decide whether Selected Surface Reflection must fork before save.
 */

import { getStructuralComponent } from '../geometry/surfaces.js';

/**
 * @param {import('../core/World.js').World|null|undefined} world
 * @param {string|null|undefined} materialId
 * @returns {number}
 */
export function countMaterialUsages(world, materialId) {
  if (!world?.actors || !materialId) return 0;
  let n = 0;
  for (const actor of world.actors) {
    const comp = getStructuralComponent(actor);
    if (!comp) continue;
    if (comp.materialId === materialId) n += 1;
    const faces = comp.faceMaterials;
    if (!faces || typeof faces !== 'object') continue;
    for (const id of Object.values(faces)) {
      if (id === materialId) n += 1;
    }
  }
  return n;
}

/**
 * True when saving Reflection onto this material would affect other faces / actors.
 * @param {import('../core/World.js').World|null|undefined} world
 * @param {string|null|undefined} materialId
 * @returns {boolean}
 */
export function materialNeedsForkForFaceEdit(world, materialId) {
  return countMaterialUsages(world, materialId) > 1;
}
