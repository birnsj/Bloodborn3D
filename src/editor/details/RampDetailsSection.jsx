import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function RampDetailsSection({
  ramp,
  disabled,
  gridSize,
  materials,
  updateSelectedRamp,
}) {
  return (
    <Collapsible title="Ramp" storageKey="details.ramp">
      <div {...tutorialProps('details.ramp')}>
        <label className="bb-field">
          <span className="bb-field__label">Width</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={ramp.width}
            onChange={(v) => updateSelectedRamp({ width: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Length (run)</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={ramp.length}
            onChange={(v) => updateSelectedRamp({ length: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Rise</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={ramp.rise}
            onChange={(v) => updateSelectedRamp({ rise: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Direction</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={ramp.direction}
            onChange={(e) => updateSelectedRamp({ direction: e.target.value })}
          >
            <option value="z+">+Z (rise toward +Z)</option>
            <option value="z-">−Z (rise toward −Z)</option>
            <option value="x+">+X (rise toward +X)</option>
            <option value="x-">−X (rise toward −X)</option>
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Thickness</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={ramp.thickness}
            onChange={(v) => updateSelectedRamp({ thickness: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Fallback Color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(ramp.color)}
            onChange={(e) => updateSelectedRamp({ color: e.target.value })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Material</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={ramp.materialId || ''}
            onChange={(e) => {
              updateSelectedRamp(actorMaterialAssignPatch(e.target.value));
            }}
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
            checked={ramp.collidable !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedRamp({ collidable: e.target.checked })}
          />
        </label>
        <p className="bb-muted">
          Collision uses a rotated slab along the slope hypotenuse, not a full bounding box.
        </p>
      </div>
    </Collapsible>
  );
}
