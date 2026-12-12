import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeOpenings } from '../../geometry/wallOpenings.js';

export function OpeningsDetailsSection({
  brush,
  disabled,
  gridSize,
  addBrushOpening,
  updateBrushOpening,
  removeBrushOpening,
}) {
  return (
    <Collapsible title="Openings" storageKey="details.openings">
      <div className="bb-field-row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          {...helpProps('details.openings.addDoor')}
          onClick={() => addBrushOpening('door')}
        >
          Add Door
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          {...helpProps('details.openings.addWindow')}
          onClick={() => addBrushOpening('window')}
        >
          Add Window
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          {...helpProps('details.openings.arch')}
          onClick={() => addBrushOpening('arch-roman')}
        >
          Add Roman Arch
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          {...helpProps('details.openings.arch')}
          onClick={() => addBrushOpening('arch-gothic')}
        >
          Add Gothic Arch
        </button>
      </div>
      {normalizeOpenings(brush.openings).length === 0 && (
        <p className="bb-muted" {...helpProps('details.openings')}>
          No openings. Add a door, window, or arched opening; geometry and collision update automatically.
        </p>
      )}
      {normalizeOpenings(brush.openings).map((opening) => (
        <div
          key={opening.id}
          className="bb-opening-card"
          style={{
            borderTop: '1px solid var(--bb-border, #333)',
            paddingTop: 8,
            marginTop: 8,
          }}
          {...helpProps(opening.profile !== 'rect' ? 'details.openings.arch' : 'details.openings.fields')}
        >
          <label className="bb-field">
            <span className="bb-field__label">Type</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={opening.type}
              onChange={(e) => updateBrushOpening(opening.id, { type: e.target.value })}
            >
              <option value="door">Door</option>
              <option value="window">Window</option>
            </select>
          </label>
          <label className="bb-field">
            <span className="bb-field__label">Profile</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={opening.profile || 'rect'}
              onChange={(e) => {
                const profile = e.target.value;
                const patch = { profile };
                if (profile !== 'rect' && !(opening.rise > 0)) {
                  patch.rise = Math.round(opening.width * 0.5);
                }
                if (profile === 'rect') patch.rise = 0;
                updateBrushOpening(opening.id, patch);
              }}
            >
              <option value="rect">Rectangular</option>
              <option value="roman">Roman arch</option>
              <option value="gothic">Gothic arch</option>
            </select>
          </label>
          <label className="bb-field">
            <span className="bb-field__label">Offset</span>
            <ScrubNumberInput
              className="bb-input"
              step={gridSize}
              disabled={disabled}
              value={opening.offset}
              onChange={(v) => updateBrushOpening(opening.id, {
                offset: v,
              })}
            />
          </label>
          <label className="bb-field">
            <span className="bb-field__label">Bottom</span>
            <ScrubNumberInput
              className="bb-input"
              step={gridSize}
              disabled={disabled}
              value={opening.bottom}
              onChange={(v) => updateBrushOpening(opening.id, {
                bottom: v,
              })}
            />
          </label>
          <label className="bb-field">
            <span className="bb-field__label">Width</span>
            <ScrubNumberInput
              className="bb-input"
              step={gridSize}
              disabled={disabled}
              value={opening.width}
              onChange={(v) => updateBrushOpening(opening.id, {
                width: v,
              })}
            />
          </label>
          <label className="bb-field">
            <span className="bb-field__label">Height</span>
            <ScrubNumberInput
              className="bb-input"
              step={gridSize}
              disabled={disabled}
              value={opening.height}
              onChange={(v) => updateBrushOpening(opening.id, {
                height: v,
              })}
            />
          </label>
          {(opening.profile === 'roman' || opening.profile === 'gothic') && (
            <>
              <label className="bb-field">
                <span className="bb-field__label">Arch Rise</span>
                <ScrubNumberInput
                  className="bb-input"
                  step={gridSize}
                  disabled={disabled}
                  value={opening.rise}
                  onChange={(v) => updateBrushOpening(opening.id, {
                    rise: v,
                  })}
                />
              </label>
              <label className="bb-field">
                <span className="bb-field__label">Curve Segments</span>
                <ScrubNumberInput
                  className="bb-input"
                  min={4}
                  max={48}
                  step={1}
                  disabled={disabled}
                  value={opening.curveResolution}
                  onChange={(v) => updateBrushOpening(opening.id, {
                    curveResolution: v,
                  })}
                />
              </label>
            </>
          )}
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => removeBrushOpening(opening.id)}
          >
            Remove
          </button>
        </div>
      ))}
    </Collapsible>
  );
}
