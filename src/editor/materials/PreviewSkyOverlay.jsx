import { SkyBoxControls } from './SkyBoxControls.jsx';
/**
 * Sky Box picker + Rotate drawn over the
 * top-left of a 3D preview, on the same row as the pane chips on the right.
 * The parent must be `position: relative`.
 */
export function PreviewSkyOverlay({
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div
      className="bb-material-preview-toolbar bb-material-preview-toolbar--start"
      role="toolbar"
      aria-label="Preview Sky Box"
    >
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
