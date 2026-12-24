import { MaterialPreviewCanvas } from '../assets/MeshPreviewCanvas.jsx';
import { ViewportShowMenu } from '../viewport/ViewportShowMenu.jsx';
import { PreviewSkyOverlay } from './PreviewSkyOverlay.jsx';
import { MaterialPreviewShapeBar } from './MaterialPreviewShapeBar.jsx';

/** Sky Box picker, drawn over the preview display. */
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

/** Live material preview with a shape icon bar and Show → Floor. */
export function MaterialPreviewStage({
  draft,
  getTextureUrl,
  shape,
  onShapeChange,
  showFloor = true,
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
        <div className="bb-measuring-stage-chrome">
          <div className="bb-measuring-stage-chrome__chips">
            <MaterialPreviewShapeBar
              shape={shape}
              onShapeChange={onShapeChange}
            />
            <ViewportShowMenu showSet="materials" />
          </div>
        </div>
        {draft ? (
          <MaterialPreviewCanvas
            definition={draft}
            color={draft.baseColor}
            getTextureUrl={getTextureUrl || null}
            shape={shape}
            showFloor={showFloor}
            sky={sky}
            skyRotation={skyRotation}
            measuring={false}
          />
        ) : (
          <p className="bb-muted">Preview appears when a material is selected.</p>
        )}
      </div>
    </div>
  );
}
