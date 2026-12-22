import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function ArchDetailsSection({
  arch,
  disabled,
  gridSize,
  materials,
  updateSelectedArch,
}) {
  return (
    <Collapsible title="Arch" storageKey="details.arch">
      <div {...tutorialProps('details.arch')}>
        <label className="bb-field">
          <span className="bb-field__label">Type</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={arch.archType}
            onChange={(e) => updateSelectedArch({ archType: e.target.value })}
          >
            <option value="roman">Roman (rounded)</option>
            <option value="gothic">Gothic (pointed)</option>
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Opening Width</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={arch.openingWidth}
            onChange={(v) => updateSelectedArch({ openingWidth: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Opening Height</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={arch.openingHeight}
            onChange={(v) => updateSelectedArch({ openingHeight: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Arch Rise</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={arch.archRise}
            onChange={(v) => updateSelectedArch({ archRise: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Thickness</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={arch.thickness}
            onChange={(v) => updateSelectedArch({ thickness: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Depth</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={arch.depth}
            onChange={(v) => updateSelectedArch({ depth: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Curve Resolution</span>
          <ScrubNumberInput
            className="bb-input"
            min={4}
            max={64}
            step={1}
            disabled={disabled}
            value={arch.curveResolution}
            onChange={(v) => updateSelectedArch({ curveResolution: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Fallback Color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(arch.color)}
            onChange={(e) => updateSelectedArch({ color: e.target.value })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Material</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={arch.materialId || ''}
            onChange={(e) => updateSelectedArch(actorMaterialAssignPatch(e.target.value))}
          >
            <option value="">(fallback color)</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>{m.name || m.id}</option>
            ))}
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Collidable</span>
          <input
            type="checkbox"
            checked={arch.collidable !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedArch({ collidable: e.target.checked })}
          />
        </label>
        <p className="bb-muted">
          Freestanding arch with an open passage. Collision uses piers plus segmented arch solids.
        </p>
      </div>
    </Collapsible>
  );
}
