import { ParticlePreviewCanvas } from './ParticlePreviewCanvas.jsx';
import { MeasuringStageChrome } from '../layout/MeasuringDisplayChip.jsx';
import { PreviewSkyOverlay } from '../materials/PreviewSkyOverlay.jsx';

/**
 * Sky Box picker over the particle preview.
 * Orbit / Floor / Pivot / Fog / PP live on Show.
 */
export function ParticlePreviewToolbar({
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

/** Live particle preview with Show flags and Sky Box overlay. */
export function ParticlePreviewStage({
  definition,
  classicOrbit,
  showFloor = true,
  showPivot = false,
  showFog = false,
  showPostProcessing = false,
  worldFog = null,
  worldPostProcessing = null,
  worldRenderer = null,
  worldRevision = 0,
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-particle-preview-stage">
      <div className="bb-particle-preview-stage__canvas">
        <ParticlePreviewToolbar
          sky={sky}
          onSkyChange={onSkyChange}
          skyRotation={skyRotation}
          onSkyRotationChange={onSkyRotationChange}
        />
        <MeasuringStageChrome showSet="particles" />
        {definition ? (
          <ParticlePreviewCanvas
            definition={definition}
            classicOrbit={classicOrbit}
            showFloor={showFloor}
            showPivot={showPivot}
            showFog={showFog}
            showPostProcessing={showPostProcessing}
            worldFog={worldFog}
            worldPostProcessing={worldPostProcessing}
            worldRenderer={worldRenderer}
            worldRevision={worldRevision}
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
