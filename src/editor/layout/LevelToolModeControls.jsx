import { useEditor } from '../EditorContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { UvEditControls } from './UvEditControls.jsx';

/**
 * Mode options for the active Level tool. Shown on the viewport so the Level bar
 * stays the same length when UV or Snap is turned on.
 */
export function LevelToolModeControls() {
  const { mode, tool, snapTwoD, setSnapTwoD, setStatus } = useEditor();
  if (mode === 'play') return null;

  if (tool === 'uv') {
    return (
      <div className="bb-level-mode-controls">
        <span className="bb-level-mode-controls__name">UV</span>
        <UvEditControls />
      </div>
    );
  }

  if (tool === 'snap') {
    return (
      <div className="bb-level-mode-controls">
        <span className="bb-level-mode-controls__name">Snap</span>
        <button
          type="button"
          className={`bb-btn${snapTwoD ? ' bb-btn--active' : ''}`}
          title="2D snap — ignore the axis perpendicular to the active view"
          onClick={() => {
            const next = !snapTwoD;
            setSnapTwoD?.(next);
            setStatus?.(next ? 'Snap 2D on' : 'Snap 2D off');
          }}
          {...helpProps('toolbar.snapTwoD')}
        >
          2D
        </button>
      </div>
    );
  }

  return null;
}
