import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { ProjectArtLibraryPanel } from './ProjectArtLibraryPanel.jsx';

/**
 * Project Art Library — top-level workspace (Bridge-style browser).
 * Asset Generation lives in the separate AI Assets workspace.
 * Hover help is off here (tutorial anchors only); float preview keeps help cards.
 */
export function ProjectArtWorkspace() {
  return (
    <div className="bb-workspace" {...tutorialProps('workspace.projectArt')}>
      <ProjectArtLibraryPanel />
    </div>
  );
}
