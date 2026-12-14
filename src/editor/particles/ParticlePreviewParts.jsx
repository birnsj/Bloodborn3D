import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SkyBoxControls } from '../materials/SkyBoxControls.jsx';
import { ParticlePreviewCanvas } from './ParticlePreviewCanvas.jsx';

/**
 * Orbit toggle + Sky Box picker over the particle preview (Material Editor–style).
 * Orbit on = classic LMB orbit; off = Level-like nav + corner ViewHelper.
 */
export function ParticlePreviewToolbar({
  classicOrbit = false,
  onClassicOrbitChange,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-material-preview-toolbar" role="toolbar" aria-label="Preview display">
      <div className="bb-skybox-controls" role="group" aria-label="Camera">
        <label className="bb-toolbar-field" {...helpProps('characters.classicOrbit')}>
          <input
            type="checkbox"
            checked={Boolean(classicOrbit)}
            onChange={(e) => onClassicOrbitChange?.(e.target.checked)}
          />
          <span>Orbit</span>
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

/** Live particle preview with Orbit / Sky Box chrome. */
export function ParticlePreviewStage({
  definition,
  classicOrbit,
  onClassicOrbitChange,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-particle-preview-stage">
      <ParticlePreviewToolbar
        classicOrbit={classicOrbit}
        onClassicOrbitChange={onClassicOrbitChange}
        sky={sky}
        onSkyChange={onSkyChange}
        skyRotation={skyRotation}
        onSkyRotationChange={onSkyRotationChange}
      />
      <div className="bb-particle-preview-stage__canvas">
        {definition ? (
          <ParticlePreviewCanvas
            definition={definition}
            classicOrbit={classicOrbit}
            sky={sky}
            skyRotation={skyRotation}
          />
        ) : (
          <p className="bb-muted bb-particle-editor__empty-preview">
            Select or create a particle system to preview.
          </p>
        )}
      </div>
    </div>
  );
}
