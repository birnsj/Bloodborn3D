import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SkyBoxControls } from '../materials/SkyBoxControls.jsx';
import { ParticlePreviewCanvas } from './ParticlePreviewCanvas.jsx';

/**
 * Orbit / Floor toggles + Sky Box picker over the particle preview
 * (Material Editor–style chrome).
 * Orbit on = classic LMB orbit; off = Level-like nav + corner ViewHelper.
 */
export function ParticlePreviewToolbar({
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
  sky,
  onSkyChange,
  skyRotation,
  onSkyRotationChange,
}) {
  return (
    <div className="bb-material-preview-toolbar" role="toolbar" aria-label="Preview display">
      <div className="bb-skybox-controls" role="group" aria-label="Camera and floor">
        <label className="bb-toolbar-field" {...helpProps('characters.classicOrbit')}>
          <input
            type="checkbox"
            checked={Boolean(classicOrbit)}
            onChange={(e) => onClassicOrbitChange?.(e.target.checked)}
          />
          <span>Orbit</span>
        </label>
        <label className="bb-toolbar-field" {...helpProps('materials.previewFloor')}>
          <input
            type="checkbox"
            checked={showFloor !== false}
            onChange={(e) => onShowFloorChange?.(e.target.checked)}
          />
          <span>Floor</span>
        </label>
        <label className="bb-toolbar-field" {...helpProps('particles.previewPivot')}>
          <input
            type="checkbox"
            checked={showPivot === true}
            onChange={(e) => onShowPivotChange?.(e.target.checked)}
          />
          <span>Pivot</span>
        </label>
        <label className="bb-toolbar-field" {...helpProps('particles.previewFog')}>
          <input
            type="checkbox"
            checked={showFog === true}
            onChange={(e) => onShowFogChange?.(e.target.checked)}
          />
          <span>Fog</span>
        </label>
        <label className="bb-toolbar-field" {...helpProps('particles.previewPp')}>
          <input
            type="checkbox"
            checked={showPostProcessing === true}
            onChange={(e) => onShowPostProcessingChange?.(e.target.checked)}
          />
          <span>PP</span>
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

/** Live particle preview with Orbit / Floor / Fog / PP / Sky Box chrome. */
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
      <ParticlePreviewToolbar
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
