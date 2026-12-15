import { CanvasWorkspace } from './CanvasWorkspace.jsx';

/**
 * Canvas work board as a Level dock panel (float by default; Settings can force tabbed).
 * Image Editor opens in the same Level dock, so both can sit side by side.
 */
export function CanvasDockPanel() {
  return (
    <div className="bb-dock-panel bb-dock-panel--canvas bb-canvas-dock">
      <CanvasWorkspace />
    </div>
  );
}
