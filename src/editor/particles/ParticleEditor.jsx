import { ParticleDefinitionForm } from './ParticleDefinitionForm.jsx';
import { ParticlePreviewCanvas } from './ParticlePreviewCanvas.jsx';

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
}) {
  return (
    <div className="bb-particle-editor">
      <div className="bb-particle-editor__viewport">
        {draft ? (
          <ParticlePreviewCanvas definition={draft} />
        ) : (
          <div className="bb-particle-editor__empty-preview bb-muted">
            Select or create a particle system to preview.
          </div>
        )}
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
            <ParticleDefinitionForm
              draft={draft}
              onChange={setDraft}
              disabled={saving}
              onGestureBegin={form.onGestureBegin}
              onGestureCommit={form.onGestureCommit}
              onGestureCancel={form.onGestureCancel}
            />
          )}
        </div>
      </div>
    </div>
  );
}
