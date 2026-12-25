import { SHAPE_LABELS } from '../../geometry/modularPiece/shapes.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditor } from '../EditorContext.jsx';
import { SetModularPiecePropertiesCommand, assignModularPieceMaterial } from '../history/modularPieceCommands.js';
import { normalizeHex } from './detailsUtils.js';

/** Dimensions are read-only here: a piece's size and grid belong to the asset it was exported from. */
export function ModularPieceDetailsSection({ piece, selectedActor, materials, disabled }) {
  const { world, executeCommand } = useEditor();
  const size = piece.dimensionsEu;
  const scale = selectedActor.transform.scale;
  const rescaled = [scale.x, scale.y, scale.z].some((value) => Math.abs(value - 1) > 1e-6);
  const known = materials.some((material) => material.id === piece.materialId);

  const set = (key, value, label) => executeCommand(new SetModularPiecePropertiesCommand({
    world,
    actorId: selectedActor.id,
    before: { [key]: piece[key] },
    after: { [key]: value },
    label,
  }));

  return (
    <Collapsible title="Modular Piece" storageKey="details.modularPiece">
      <div className="bb-field-caption">
        {SHAPE_LABELS[piece.shape]} · {size.x} × {size.y} × {size.z} eu
      </div>
      {rescaled && (
        <p className="bb-muted">Scale is not 1, so the size above and the grid no longer measure true.</p>
      )}
      <label className="bb-field" {...helpProps('details.modularPiece.material')}>
        <span className="bb-field__label">Material</span>
        <select
          className="bb-input"
          value={piece.materialId || ''}
          disabled={disabled}
          onChange={(e) => assignModularPieceMaterial({
            world,
            actorIds: [selectedActor.id],
            materialId: e.target.value || null,
            executeCommand,
          })}
        >
          <option value="">None (flat color)</option>
          {piece.materialId && !known && <option value={piece.materialId}>Missing material</option>}
          {materials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
        </select>
      </label>
      <label className="bb-field" {...helpProps('details.modularPiece.color')}>
        <span className="bb-field__label">Color</span>
        <input
          className="bb-input"
          type="color"
          value={normalizeHex(piece.color)}
          disabled={disabled}
          onChange={(e) => set('color', e.target.value, 'Change piece color')}
        />
      </label>
      <label className="bb-field" {...helpProps('details.collision.collidable')}>
        <span className="bb-field__label">Collidable</span>
        <input
          type="checkbox"
          checked={piece.collidable !== false}
          disabled={disabled}
          onChange={(e) => set('collidable', e.target.checked, 'Toggle piece collision')}
        />
      </label>
    </Collapsible>
  );
}
