import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ProjectArtLibraryPanel } from './ProjectArtLibraryPanel.jsx';

/**
 * Project Art Library — top-level workspace (Bridge-style browser).
 * Asset Generation lives in the separate AI Assets workspace.
 */
export function ProjectArtWorkspace() {
  return (
    <div className="bb-workspace" {...helpProps('workspace.projectArt')}>
      <ProjectArtLibraryPanel />
    </div>
  );
}
