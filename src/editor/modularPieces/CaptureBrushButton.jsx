import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditor } from '../EditorContext.jsx';
import { captureBrushPiece } from './captureBrush.js';

/** Its own component so editor selection changes do not re-render the whole list. */
export function CaptureBrushButton({ onCapture, onRefused }) {
  const { world, selectedActorIds } = useEditor();

  return (
    <button
      type="button"
      className="bb-btn"
      disabled={!selectedActorIds.length}
      {...helpProps('modularPiece.capture', selectedActorIds.length ? null : 'Select a convex brush in the level first.')}
      onClick={() => {
        const actors = selectedActorIds.map((id) => world?.getActor(id)).filter(Boolean);
        const captured = captureBrushPiece(actors);
        if (captured.ok) onCapture(captured.row);
        else onRefused(captured.message);
      }}
    >
      Capture Brush
    </button>
  );
}
