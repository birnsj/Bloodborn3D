import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function CurvedWallDetailsSection({
  curvedWall,
  disabled,
  gridSize,
  materials,
  updateSelectedCurvedWall,
}) {
  return (
    <Collapsible title="Curved Wall" storageKey="details.curvedWall">
      <div {...tutorialProps('details.curvedWall')}>
        <label className="bb-field">
          <span className="bb-field__label">Radius</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={curvedWall.radius}
            onChange={(v) => updateSelectedCurvedWall({ radius: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Sweep Angle (°)</span>
          <ScrubNumberInput
            className="bb-input"
            min={1}
            max={360}
            step={5}
            disabled={disabled}
            value={curvedWall.sweepAngle}
            onChange={(v) => updateSelectedCurvedWall({ sweepAngle: v })}
          />
        </label>
        <div className="bb-seg" style={{ marginBottom: 8 }}>
          {[45, 90, 180, 360].map((deg) => (
            <button
              key={deg}
              type="button"
              className={`bb-btn${Number(curvedWall.sweepAngle) === deg ? ' bb-btn--active' : ''}`}
              disabled={disabled}
              onClick={() => updateSelectedCurvedWall({ sweepAngle: deg })}
            >
              {deg}°
            </button>
          ))}
        </div>
        <label className="bb-field">
          <span className="bb-field__label">Start Angle (°)</span>
          <ScrubNumberInput
            className="bb-input"
            step={5}
            disabled={disabled}
            value={curvedWall.startAngle}
            onChange={(v) => updateSelectedCurvedWall({ startAngle: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Height</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={curvedWall.height}
            onChange={(v) => updateSelectedCurvedWall({ height: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Thickness</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={curvedWall.thickness}
            onChange={(v) => updateSelectedCurvedWall({ thickness: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Curve Resolution</span>
          <ScrubNumberInput
            className="bb-input"
            min={4}
            max={128}
            step={1}
            disabled={disabled}
            value={curvedWall.curveResolution}
            onChange={(v) => updateSelectedCurvedWall({ curveResolution: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Clockwise</span>
          <input
            type="checkbox"
            checked={Boolean(curvedWall.clockwise)}
            disabled={disabled}
            onChange={(e) => updateSelectedCurvedWall({ clockwise: e.target.checked })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Fallback Color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(curvedWall.color)}
            onChange={(e) => updateSelectedCurvedWall({ color: e.target.value })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Material</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={curvedWall.materialId || ''}
            onChange={(e) => updateSelectedCurvedWall(actorMaterialAssignPatch(e.target.value))}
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
            checked={curvedWall.collidable !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedCurvedWall({ collidable: e.target.checked })}
          />
        </label>
        <p className="bb-muted">
          Openings are not supported on curved walls. Cut doors/arches in adjacent straight wall segments.
        </p>
      </div>
    </Collapsible>
  );
}
