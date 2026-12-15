import { useWorkspaceToolContent } from './WorkspaceToolContentContext.jsx';

/** Locked center panel: the full-screen workspace body (Canvas, Project Art, …). */
export function WorkspaceMainDockPanel() {
  const content = useWorkspaceToolContent();
  return (
    <div className="bb-dock-panel bb-dock-panel--workspace-main">
      {content}
    </div>
  );
}
