import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function ColumnDetailsSection({
  column,
  disabled,
  gridSize,
  materials,
  updateSelectedColumn,
}) {
  return (
    <Collapsible title="Column" storageKey="details.column">
      <div {...tutorialProps('details.column')}>
        <label className="bb-field">
          <span className="bb-field__label">Shape</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={column.shape}
            onChange={(e) => updateSelectedColumn({ shape: e.target.value })}
          >
            <option value="round">Round</option>
            <option value="square">Square</option>
            <option value="hexagon">Hexagon</option>
            <option value="octagon">Octagon</option>
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Height</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={column.height}
            onChange={(v) => updateSelectedColumn({ height: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Radius / Width</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={column.radius}
            onChange={(v) => updateSelectedColumn({ radius: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Sides</span>
          <ScrubNumberInput
            className="bb-input"
            min={3}
            max={64}
            step={1}
            disabled={disabled}
            value={column.sides}
            onChange={(v) => updateSelectedColumn({ sides: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Base</span>
          <input
            type="checkbox"
            checked={column.baseEnabled !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedColumn({ baseEnabled: e.target.checked })}
          />
        </label>
        {column.baseEnabled !== false && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Base Height</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={column.baseHeight}
                onChange={(v) => updateSelectedColumn({ baseHeight: v })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Base Radius</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={column.baseRadius ?? Math.round(column.radius * 1.25)}
                onChange={(v) => updateSelectedColumn({ baseRadius: v })}
              />
            </label>
          </>
        )}
        <label className="bb-field">
          <span className="bb-field__label">Capital</span>
          <input
            type="checkbox"
            checked={column.capitalEnabled !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedColumn({ capitalEnabled: e.target.checked })}
          />
        </label>
        {column.capitalEnabled !== false && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Capital Height</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={column.capitalHeight}
                onChange={(v) => updateSelectedColumn({ capitalHeight: v })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Capital Radius</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={column.capitalRadius ?? Math.round(column.radius * 1.2)}
                onChange={(v) => updateSelectedColumn({ capitalRadius: v })}
              />
            </label>
          </>
        )}
        <label className="bb-field">
          <span className="bb-field__label">Fallback Color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(column.color)}
            onChange={(e) => updateSelectedColumn({ color: e.target.value })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Material</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={column.materialId || ''}
            onChange={(e) => updateSelectedColumn(actorMaterialAssignPatch(e.target.value))}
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
            checked={column.collidable !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedColumn({ collidable: e.target.checked })}
          />
        </label>
      </div>
    </Collapsible>
  );
}
