import { SkyBoxControls } from './SkyBoxControls.jsx';
/**
 * Sky Box picker + Rotate drawn over the
 * top-right of a 3D preview, the same place the Material Editor puts the Sky Box.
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
      className="bb-material-preview-toolbar bb-material-preview-toolbar--end"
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
