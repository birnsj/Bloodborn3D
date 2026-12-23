import { useEditor } from '../EditorContext.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import {
  GridSizeField,
  RotationSnapField,
  ScaleSnapField,
} from '../layout/GridSnapControls.jsx';

/**
 * Skybox workspace top bar. Same fields and same grid-then-gizmo order as the Level top bar,
 * reading the same global settings.
 */
export function SkyboxToolBar() {
  const { mode } = useEditor();
  const isPlay = mode === 'play';
  const playReason = isPlay ? 'Unavailable during Play mode.' : null;

  return (
    <div className="bb-level-toolbar" role="toolbar" aria-label="Skybox grid and snap">
      <GridSizeField disabled={isPlay} disabledReason={playReason} />
      <RotationSnapField disabled={isPlay} disabledReason={playReason} />
      <ScaleSnapField disabled={isPlay} disabledReason={playReason} />
      <div className="bb-toolbar-divider" />
      <GizmoSpaceButtons disabled={isPlay} disabledReason={playReason} />
    </div>
  );
}
