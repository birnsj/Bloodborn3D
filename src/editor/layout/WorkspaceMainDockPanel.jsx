import { useLayout } from './LayoutContext.jsx';
import { EditorIdentityBar } from './EditorIdentityBar.jsx';
import { useWorkspaceToolContent } from './WorkspaceToolContentContext.jsx';

/** Locked center panel: the full-screen workspace body (Canvas, Project Art, …). */
export function WorkspaceMainDockPanel() {
  const content = useWorkspaceToolContent();
  const { layout } = useLayout();
  return (
    <div className="bb-dock-panel bb-dock-panel--workspace-main">
      <EditorIdentityBar editorId={layout.workspace} />
      {content}
    </div>
  );
}
