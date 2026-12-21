import { ParticlePreviewCanvas } from './ParticlePreviewCanvas.jsx';
import { MeasuringStageChrome } from '../layout/MeasuringDisplayChip.jsx';
import { DisplayActionChip } from '../layout/PreviewOverlayChips.jsx';
import { PreviewSkyOverlay } from '../materials/PreviewSkyOverlay.jsx';

/**
 * Orbit / Floor / Pivot / Fog / PP chips + Sky Box picker over the particle preview.
 * Orbit on = classic LMB orbit; off = Level-like nav + corner ViewHelper.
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

function ParticlePreviewChips({
  classicOrbit = false,
  onClassicOrbitChange,
  showFloor = true,
  onShowFloorChange,
  showPivot = false,
  onShowPivotChange,
  showFog = false,
  onShowFogChange,
  showPostProcessing = false,
  onShowPostProcessingChange,
}) {
  return (
    <>
      <DisplayActionChip
        label="Orbit"
        on={Boolean(classicOrbit)}
        titleOn="Use Level-like camera (RMB look)"
        titleOff="Use classic left-drag orbit"
        helpId="characters.classicOrbit"
        onToggle={onClassicOrbitChange}
      />
      <DisplayActionChip
        label="Floor"
        on={showFloor !== false}
        titleOn="Hide the preview floor"
        titleOff="Show the preview floor"
        helpId="materials.previewFloor"
        onToggle={onShowFloorChange}
      />
      <DisplayActionChip
        label="Pivot"
        on={showPivot === true}
        titleOn="Hide the effect pivot"
        titleOff="Show the effect pivot"
        helpId="particles.previewPivot"
        onToggle={onShowPivotChange}
      />
      <DisplayActionChip
        label="Fog"
        on={showFog === true}
        titleOn="Hide fog"
        titleOff="Show fog"
        helpId="particles.previewFog"
        onToggle={onShowFogChange}
      />
      <DisplayActionChip
        label="PP"
        on={showPostProcessing === true}
        titleOn="Hide post-processing"
        titleOff="Show post-processing"
        helpId="particles.previewPp"
        onToggle={onShowPostProcessingChange}
      />
    </>
  );
}

/** Live particle preview with Orbit / Floor / Fog / PP chips and Sky Box overlay. */
export function ParticlePreviewStage({
  definition,
  classicOrbit,
  onClassicOrbitChange,
  showFloor = true,
  onShowFloorChange,
  showPivot = false,
  onShowPivotChange,
  showFog = false,
  onShowFogChange,
  showPostProcessing = false,
  onShowPostProcessingChange,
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
        <MeasuringStageChrome>
          <ParticlePreviewChips
            classicOrbit={classicOrbit}
            onClassicOrbitChange={onClassicOrbitChange}
            showFloor={showFloor}
            onShowFloorChange={onShowFloorChange}
            showPivot={showPivot}
            onShowPivotChange={onShowPivotChange}
            showFog={showFog}
            onShowFogChange={onShowFogChange}
            showPostProcessing={showPostProcessing}
            onShowPostProcessingChange={onShowPostProcessingChange}
          />
        </MeasuringStageChrome>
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