import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';

export function WallJoinDetailsSection({
  brush,
  disabled,
  joinSelectedWallToNearest,
  updateSelectedBrush,
}) {
  return (
    <Collapsible title="Wall Join" storageKey="details.wallJoin" defaultOpen={false}>
      <div {...tutorialProps('details.wallJoin')}>
        <p className="bb-muted">
          Snap this wall’s endpoint to the nearest neighboring wall endpoint and apply miters. Walls stay separate actors.
        </p>
        <div className="bb-field-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => joinSelectedWallToNearest({ movingEndId: 'start' })}
          >
            Join Start
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => joinSelectedWallToNearest({ movingEndId: 'end' })}
          >
            Join End
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => joinSelectedWallToNearest({ movingEndId: 'end', orient: true })}
          >
            Join End + Orient
          </button>
        </div>
        {brush && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Miter Start (°)</span>
              <ScrubNumberInput
                className="bb-input"
                step={1}
                disabled={disabled}
                value={brush.miterStart || 0}
                onChange={(v) => updateSelectedBrush({ miterStart: v })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Miter End (°)</span>
              <ScrubNumberInput
                className="bb-input"
                step={1}
                disabled={disabled}
                value={brush.miterEnd || 0}
                onChange={(v) => updateSelectedBrush({ miterEnd: v })}
              />
            </label>
            {brush.openings?.length > 0 && (Math.abs(brush.miterStart) > 0.01 || Math.abs(brush.miterEnd) > 0.01) && (
              <p className="bb-muted">
                Miters are ignored in mesh/collision while openings are present (openings use the rectangular solid path).
              </p>
            )}
          </>
        )}
      </div>
    </Collapsible>
  );
}
