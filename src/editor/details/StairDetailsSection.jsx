import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { actorMaterialAssignPatch } from '../actorMaterialAssign.js';

export function StairDetailsSection({
  stair,
  disabled,
  gridSize,
  materials,
  updateSelectedStair,
}) {
  return (
    <Collapsible title="Stairs" storageKey="details.stair">
      <div {...tutorialProps('details.stair')}>
        <label className="bb-field" {...helpProps('details.stair.type')}>
          <span className="bb-field__label">Type</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={stair.stairType || 'straight'}
            onChange={(e) => updateSelectedStair({ stairType: e.target.value })}
          >
            <option value="straight">Straight</option>
            <option value="curved">Curved</option>
            <option value="spiral">Spiral</option>
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Width</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={stair.width}
            onChange={(v) => updateSelectedStair({ width: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Step Count</span>
          <ScrubNumberInput
            className="bb-input"
            min={1}
            step={1}
            disabled={disabled}
            value={stair.stepCount}
            onChange={(v) => updateSelectedStair({ stepCount: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Step Height</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={stair.stepHeight}
            onChange={(v) => updateSelectedStair({ stepHeight: v })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Total Rise</span>
          <ScrubNumberInput
            className="bb-input"
            step={gridSize}
            disabled={disabled}
            value={stair.totalRise}
            onChange={(v) => updateSelectedStair({ totalRise: v })}
          />
        </label>
        {(stair.stairType || 'straight') === 'straight' && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Tread Depth</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={stair.treadDepth}
                onChange={(v) => updateSelectedStair({ treadDepth: v })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Direction</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={stair.direction}
                onChange={(e) => updateSelectedStair({ direction: e.target.value })}
              >
                <option value="z+">+Z</option>
                <option value="z-">−Z</option>
                <option value="x+">+X</option>
                <option value="x-">−X</option>
              </select>
            </label>
          </>
        )}
        {(stair.stairType === 'curved' || stair.stairType === 'spiral') && (
          <>
            <label className="bb-field" {...helpProps('details.stair.innerRadius')}>
              <span className="bb-field__label">Inner Radius</span>
              <ScrubNumberInput
                className="bb-input"
                step={gridSize}
                disabled={disabled}
                value={stair.innerRadius}
                onChange={(v) => updateSelectedStair({ innerRadius: v })}
              />
            </label>
            <label className="bb-field" {...helpProps('details.stair.sweep')}>
              <span className="bb-field__label">Sweep Angle (°)</span>
              <ScrubNumberInput
                className="bb-input"
                min={1}
                max={720}
                step={15}
                disabled={disabled}
                value={stair.sweepAngle}
                onChange={(v) => updateSelectedStair({ sweepAngle: v })}
              />
            </label>
            <div className="bb-seg" style={{ marginBottom: 8 }}>
              {[90, 180, 270, 360].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  className={`bb-btn${Number(stair.sweepAngle) === deg ? ' bb-btn--active' : ''}`}
                  disabled={disabled}
                  onClick={() => updateSelectedStair({ sweepAngle: deg })}
                >
                  {deg}°
                </button>
              ))}
            </div>
            <label className="bb-field" {...helpProps('details.stair.winding')}>
              <span className="bb-field__label">Winding</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={stair.clockwise !== false ? 'cw' : 'ccw'}
                onChange={(e) => updateSelectedStair({
                  clockwise: e.target.value === 'cw',
                })}
              >
                <option value="cw">Clockwise</option>
                <option value="ccw">Counterclockwise</option>
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Start Angle (°)</span>
              <ScrubNumberInput
                className="bb-input"
                step={15}
                disabled={disabled}
                value={stair.startAngle}
                onChange={(v) => updateSelectedStair({ startAngle: v })}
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
            value={normalizeHex(stair.color)}
            onChange={(e) => updateSelectedStair({ color: e.target.value })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Material</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={stair.materialId || ''}
            onChange={(e) => updateSelectedStair(actorMaterialAssignPatch(e.target.value))}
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
            checked={stair.collidable !== false}
            disabled={disabled}
            onChange={(e) => updateSelectedStair({ collidable: e.target.checked })}
          />
        </label>
        <p className="bb-muted">
          {(stair.stairType || 'straight') === 'straight'
            ? `Straight · ${stair.stepCount} step boxes · run ${Math.round(stair.length)} · rise ${Math.round(stair.totalRise)}`
            : `${stair.stairType === 'spiral' ? 'Spiral' : 'Curved'} · ${stair.stepCount} wedge steps · sweep ${stair.sweepAngle}° · rise ${Math.round(stair.totalRise)}`}
        </p>
      </div>
    </Collapsible>
  );
}
