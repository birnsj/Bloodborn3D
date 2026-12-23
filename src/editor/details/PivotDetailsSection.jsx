import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { AxisInputs } from './scrubFields.jsx';

export function PivotDetailsSection({
  selectedActor,
  gridSize,
  disabled,
  pivotEditMode,
  setPivotEditMode,
  updateSelectedContentOffset,
  applyPivotPresetToSelected,
}) {
  return (
    <Collapsible title="Pivot" storageKey="details.pivot">
      <p className="bb-muted" {...helpProps('details.pivot')}>
        Content offset is relative to this actor origin. Editing the pivot
        moves this actor origin in the open level. Visible geometry and
        children stay put. Other actors and the mesh asset stay unchanged.
      </p>
      <div className="bb-field-caption">Content offset</div>
      <AxisInputs
        values={selectedActor.contentOffset || { x: 0, y: 0, z: 0 }}
        step={gridSize}
        disabled={disabled}
        helpId="details.pivot.offset"
        onChange={(partial) => updateSelectedContentOffset?.(partial)}
      />
      <div className="bb-row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <button
          type="button"
          className={`bb-btn${pivotEditMode ? ' bb-btn--active' : ''}`}
          disabled={disabled}
          onClick={() => setPivotEditMode?.(!pivotEditMode)}
          {...helpProps('details.pivot.editMode')}
        >
          {pivotEditMode ? 'Exit Pivot Edit' : 'Pivot Edit'}
        </button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('original')} {...helpProps('details.pivot.presets')}>Reset</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('center')} {...helpProps('details.pivot.presets')}>Center</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('bottomCenter')} {...helpProps('details.pivot.presets')}>Bottom</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('topCenter')} {...helpProps('details.pivot.presets')}>Top</button>
      </div>
      <div className="bb-row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNx')} {...helpProps('details.pivot.presets')}>−X</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePx')} {...helpProps('details.pivot.presets')}>+X</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNy')} {...helpProps('details.pivot.presets')}>−Y</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePy')} {...helpProps('details.pivot.presets')}>+Y</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNz')} {...helpProps('details.pivot.presets')}>−Z</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePz')} {...helpProps('details.pivot.presets')}>+Z</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('cornerMin')} {...helpProps('details.pivot.presets')}>Corner −</button>
        <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('cornerMax')} {...helpProps('details.pivot.presets')}>Corner +</button>
      </div>
    </Collapsible>
  );
}
