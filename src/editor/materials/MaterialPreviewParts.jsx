import { MaterialPreviewCanvas } from '../assets/MeshPreviewCanvas.jsx';
import { PREVIEW_SHAPES } from './previewDisplayOptions.js';
import { MeasuringStageChrome } from '../layout/MeasuringDisplayChip.jsx';
import { DisplayActionChip } from '../layout/PreviewOverlayChips.jsx';
import { PreviewSkyOverlay } from './PreviewSkyOverlay.jsx';

/** Shape chips, Floor chip, and the Sky Box picker, drawn over the preview display. */
export function PreviewDisplayToolbar({
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <PreviewSkyOverlay
      sky={sky}
      onSkyChange={onSkyChange}
      skyRotation={skyRotation}
      onSkyRotationChange={onSkyRotationChange}
    />
  );
}

function MaterialPreviewChips({
  shape,
  onShapeChange,
  showFloor = true,
  onShowFloorChange,
}) {
  return (
    <>
      {PREVIEW_SHAPES.map((s) => (
        <DisplayActionChip
          key={s.id}
          label={s.label}
          on={shape === s.id}
          titleOn={s.label}
          titleOff={s.label}
          onToggle={() => onShapeChange?.(s.id)}
        />
      ))}
      <DisplayActionChip
        label="Floor"
        on={showFloor !== false}
        titleOn="Hide the preview floor"
        titleOff="Show the preview floor"
        helpId="materials.previewFloor"
        onToggle={onShowFloorChange}
      />
    </>
  );
}

/** Live material preview with its display chips. */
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
      <div className="bb-material-preview-stage__canvas">
        <PreviewDisplayToolbar
          sky={sky}
          onSkyChange={onSkyChange}
          skyRotation={skyRotation}
          onSkyRotationChange={onSkyRotationChange}
        />
        <MeasuringStageChrome>
          <MaterialPreviewChips
            shape={shape}
            onShapeChange={onShapeChange}
            showFloor={showFloor}
            onShowFloorChange={onShowFloorChange}
          />
        </MeasuringStageChrome>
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
