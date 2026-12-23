import { useEditor } from '../EditorContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * UV target while UV edit mode is on. Lives with the viewport, not the Level bar,
 * so turning UV on does not lengthen the toolbar.
 * Face | Object: which layer a drag, widget gesture or arrow press edits
 * (the clicked face, or the whole object). Texture operations live on the
 * on-face widget; T / E / R and Tab still switch those operations.
 */
export function UvEditControls() {
  const { uvEdit } = useEditor();

  return (
    <div className="bb-seg" role="group" aria-label="UV target">
      <button
        type="button"
        className={`bb-btn${uvEdit.target === 'face' ? ' bb-btn--active' : ''}`}
        title="Face — edit the clicked face only"
        onClick={() => uvEdit.setTarget('face')}
        {...helpProps('toolbar.uvFace')}
      >
        Face
      </button>
      <button
        type="button"
        className={`bb-btn${uvEdit.target === 'object' ? ' bb-btn--active' : ''}`}
        title="Object — edit every selected object"
        onClick={() => uvEdit.setTarget('object')}
        {...helpProps('toolbar.uvObject')}
      >
        Object
      </button>
    </div>
  );
}
