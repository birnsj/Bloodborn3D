import { MaterialPreviewCanvas } from '../assets/MeshPreviewCanvas.jsx';
import { PREVIEW_SHAPES } from './previewDisplayOptions.js';
import { SkyBoxControls } from './SkyBoxControls.jsx';

/** Shape buttons and the Sky Box picker, drawn over the preview display. */
export function PreviewDisplayToolbar({
  shape,
  onShapeChange,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-material-preview-toolbar" role="toolbar" aria-label="Preview display">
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
