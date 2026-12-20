import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { ParticleAiGenerateStrip } from './ParticleAiGenerateStrip.jsx';
import { ParticleDefinitionForm } from './ParticleDefinitionForm.jsx';
import { ParticlePreviewStage } from './ParticlePreviewParts.jsx';

/**
 * Flat body of the Particle Editor: preview left, picker / actions / form right.
 */
export function ParticleEditor({
  draft,
  setDraft,
  title,
  dirty,
  loading,
  saving,
  picker,
  toolbar,
  form,
  preview,
}) {
  const applyAiDefinition = (definition) => {
    form?.onGestureBegin?.();
    const next = normalizeParticleSystemDefinition({
      ...definition,
      id: draft?.id || definition.id,
      createdAt: draft?.createdAt || definition.createdAt,
    });
    setDraft(next);
    form?.onGestureCommit?.(next);
  };

  return (
    <div className="bb-particle-editor">
      <div className="bb-particle-editor__viewport">
        <ParticlePreviewStage
          definition={draft}
          classicOrbit={preview.classicOrbit}
          onClassicOrbitChange={preview.onClassicOrbitChange}
          showFloor={preview.showFloor}
          onShowFloorChange={preview.onShowFloorChange}
          showPivot={preview.showPivot}
          onShowPivotChange={preview.onShowPivotChange}
          showFog={preview.showFog}
          onShowFogChange={preview.onShowFogChange}
          showPostProcessing={preview.showPostProcessing}
          onShowPostProcessingChange={preview.onShowPostProcessingChange}
          worldFog={preview.worldFog}
          worldPostProcessing={preview.worldPostProcessing}
          worldRenderer={preview.worldRenderer}
          worldRevision={preview.worldRevision}
          sky={preview.sky}
          onSkyChange={preview.onSkyChange}
          skyRotation={preview.skyRotation}
          onSkyRotationChange={preview.onSkyRotationChange}
        />
      </div>
      <div className="bb-particle-editor__sidebar">
        <div className="bb-particle-editor__sidebar-toolbar">
          {picker}
          <div className="bb-particle-editor__name">
            {title}
            {dirty ? ' •' : ''}
          </div>
          {toolbar}
        </div>
        <div className="bb-particle-editor__sidebar-body">
          {loading && <p className="bb-muted">Loading particle system…</p>}
          {!loading && !draft && <p className="bb-muted">Select or create a particle system to edit.</p>}
          {!loading && draft && (
            <>
              <ParticleAiGenerateStrip
                draft={draft}
                disabled={saving}
                onApplyDefinition={applyAiDefinition}
              />
              <ParticleDefinitionForm
                draft={draft}
                onChange={setDraft}
                disabled={saving}
                onGestureBegin={form.onGestureBegin}
                onGestureCommit={form.onGestureCommit}
                onGestureCancel={form.onGestureCancel}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
