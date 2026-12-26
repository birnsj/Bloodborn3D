import { MaterialDefinitionForm } from './MaterialDefinitionForm.jsx';
import { MaterialInstancePanel } from './MaterialInstancePanel.jsx';
import { MaterialPreviewStage } from './MaterialPreviewParts.jsx';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';

/**
 * Flat body of the Material Editor, laid out like the Texture Editor: the preview is
 * the viewport on the left; the sidebar on the right holds the picker, actions and
 * property form. The window owns the draft; this only lays it out.
 */
export function MaterialEditor({
  draft,
  setDraft,
  title,
  dirty,
  loading,
  saving,
  picker,
  toolbar,
  preview,
  form,
  instance = null,
  onOpenParent,
}) {
  return (
    <div className="bb-material-editor">
      <div className="bb-material-editor__viewport">
        <MaterialPreviewStage
          draft={draft}
          getTextureUrl={preview.getTextureUrl}
          shape={preview.shape}
          onShapeChange={preview.onShapeChange}
          showFloor={preview.showFloor}
          sky={preview.sky}
          onSkyChange={preview.onSkyChange}
          skyRotation={preview.skyRotation}
          onSkyRotationChange={preview.onSkyRotationChange}
        />
      </div>
      <div className="bb-material-editor__sidebar">
        <EditorIdentityBar editorId="materialEditor" />
        <div className="bb-material-editor__sidebar-toolbar">
          {picker}
          <div className="bb-material-editor__name">
            {title}
            {dirty ? ' •' : ''}
          </div>
          {toolbar}
        </div>
        <div className="bb-material-editor__sidebar-body">
          {loading && <p className="bb-muted">Loading material…</p>}
          {!loading && !draft && <p className="bb-muted">Select or create a material to edit.</p>}
          {!loading && draft && instance && (
            <MaterialInstancePanel instance={instance} onOpenParent={onOpenParent} disabled={saving} />
          )}
          {!loading && draft && (
            <MaterialDefinitionForm
              isInstance={Boolean(instance)}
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
