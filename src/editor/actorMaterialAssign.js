/**
 * Whole-object material assign: every face uses the actor material.
 * Per-face overrides (Surface / drop-on-face / Selected Surface) stay a separate write.
 *
 * @param {string|null|undefined} materialId
 * @returns {{ materialId: string|null, faceMaterials: null }}
 */
export function actorMaterialAssignPatch(materialId) {
  return {
    materialId: materialId || null,
    faceMaterials: null,
  };
}
