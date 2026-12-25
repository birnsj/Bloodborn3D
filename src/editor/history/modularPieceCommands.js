import { applyPlainComponentPatch, createComponentPropertiesCommandClass } from './componentPropertyCommands.js';

export const SetModularPiecePropertiesCommand = createComponentPropertiesCommandClass({
  componentType: 'ModularPiece',
  applyPatch: applyPlainComponentPatch,
  defaultLabel: 'Edit modular piece',
});

/**
 * Assign a material to every modular piece in the selection.
 * Pieces are not structural brushes, so the face-based material path skips them.
 * @returns {number} pieces changed
 */
export function assignModularPieceMaterial({ world, actorIds, materialId, executeCommand }) {
  let changed = 0;
  for (const actorId of actorIds || []) {
    const comp = world?.getActor(actorId)?.getComponent('ModularPiece');
    if (!comp || comp.materialId === materialId) continue;
    executeCommand(new SetModularPiecePropertiesCommand({
      world,
      actorId,
      before: { materialId: comp.materialId, textureAssetId: comp.textureAssetId },
      after: { materialId, textureAssetId: null },
      label: 'Assign material',
    }));
    changed += 1;
  }
  return changed;
}
