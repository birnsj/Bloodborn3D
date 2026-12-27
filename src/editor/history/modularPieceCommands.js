import { CompositeCommand } from './commands.js';
import { applyPlainComponentPatch, createComponentPropertiesCommandClass } from './componentPropertyCommands.js';

export const SetModularPiecePropertiesCommand = createComponentPropertiesCommandClass({
  componentType: 'ModularPiece',
  applyPatch: applyPlainComponentPatch,
  defaultLabel: 'Edit modular piece',
});

/**
 * Assign a material to every modular piece in the selection, as one undo step.
 * Pieces are not structural brushes, so the face-based material path skips them.
 * @returns {number} pieces changed
 */
export function assignModularPieceMaterial({ world, actorIds, materialId, executeCommand }) {
  const label = 'Assign material';
  const commands = [];
  for (const actorId of actorIds || []) {
    const comp = world?.getActor(actorId)?.getComponent('ModularPiece');
    if (!comp || comp.materialId === materialId) continue;
    commands.push(new SetModularPiecePropertiesCommand({
      world,
      actorId,
      before: { materialId: comp.materialId, textureAssetId: comp.textureAssetId },
      after: { materialId, textureAssetId: null },
      label,
    }));
  }
  if (commands.length) {
    executeCommand(commands.length === 1 ? commands[0] : new CompositeCommand({ commands, label }));
  }
  return commands.length;
}
