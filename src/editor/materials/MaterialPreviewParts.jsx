import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MaterialPreviewCanvas } from '../assets/MeshPreviewCanvas.jsx';
import { PREVIEW_SHAPES } from './previewDisplayOptions.js';
import { SkyBoxControls } from './SkyBoxControls.jsx';

/** Shape buttons, Floor toggle, and the Sky Box picker, drawn over the preview display. */
export function PreviewDisplayToolbar({
  shape,
  onShapeChange,
  showFloor = true,
  onShowFloorChange,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-material-preview-toolbar" role="toolbar" aria-label="Preview display">
      <div className="bb-material-preview-toolbar__shapes" role="group" aria-label="Preview shape and floor">
        <div className="bb-seg" role="group" aria-label="Preview shape">
          {PREVIEW_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`bb-btn${shape === s.id ? ' bb-btn--active' : ''}`}
              title={s.label}
              aria-pressed={shape === s.id}
              onClick={() => onShapeChange?.(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className="bb-toolbar-field" {...helpProps('materials.previewFloor')}>
          <input
            type="checkbox"
            checked={showFloor !== false}
            onChange={(e) => onShowFloorChange?.(e.target.checked)}
          />
          <span>Floor</span>
        </label>
      </div>
      <fieldset className="bb-material-preview-toolbar__sky" aria-label="Sky Box">
        <SkyBoxControls
          sky={sky}
          onSkyChange={onSkyChange}
          skyRotation={skyRotation}
          onSkyRotationChange={onSkyRotationChange}
        />
      </fieldset>
    </div>
  );
}

/** Live material preview with its display toolbar. */
export function MaterialPreviewStage({
  draft,
  getTextureUrl,
  shape,
  onShapeChange,
  showFloor = true,
  onShowFloorChange,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-material-preview-stage">
      <PreviewDisplayToolbar
        shape={shape}
        onShapeChange={onShapeChange}
        showFloor={showFloor}
        onShowFloorChange={onShowFloorChange}
        sky={sky}
        onSkyChange={onSkyChange}
        skyRotation={skyRotation}
        onSkyRotationChange={onSkyRotationChange}
      />
      <div className="bb-material-preview-stage__canvas">
        {draft ? (
          <MaterialPreviewCanvas
            definition={draft}
            color={draft.baseColor}
            getTextureUrl={getTextureUrl || null}
            shape={shape}
            showFloor={showFloor}
            sky={sky}
            skyRotation={skyRotation}
          />
        ) : (
          <p className="bb-muted">Preview appears when a material is selected.</p>
        )}
      </div>
    </div>
  );
}
