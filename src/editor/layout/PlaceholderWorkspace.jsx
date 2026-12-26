import { EditorIdentityBar } from './EditorIdentityBar.jsx';
import { WORKSPACES } from './layoutPrefs.js';

export function PlaceholderWorkspace({ workspaceId }) {
  const ws = WORKSPACES.find((w) => w.id === workspaceId);
  return (
    <div className="bb-placeholder-workspace">
      <EditorIdentityBar editorId={workspaceId} />
      <div className="bb-placeholder-workspace__card">
        <h2>{ws?.label || 'Workspace'}</h2>
        <p>
          This workspace is reserved and not started yet.
          Use Level Editor, Characters, Animation, AI Assets, and the other live tabs for authoring today.
        </p>
        <p className="bb-muted">No fabricated tools or demo content in this panel.</p>
      </div>
    </div>
  );
}
