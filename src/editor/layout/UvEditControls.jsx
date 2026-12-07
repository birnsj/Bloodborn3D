import { useEditor } from '../EditorContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

const MODES = [
  { id: 'move', label: 'Scroll', key: 'T', help: 'toolbar.uvScroll' },
  { id: 'rotate', label: 'Rotate', key: 'E', help: 'toolbar.uvRotate' },
  { id: 'scale', label: 'Scale', key: 'R', help: 'toolbar.uvScale' },
];

/**
 * Extra toolbar controls while UV edit mode is on:
 *  Face | Object  which layer a drag or arrow press edits (the clicked face, or the whole object)
 *  Scroll | Rotate | Scale  the UV operations (T / E / R); Move is not used here because W flies the camera
 */
export function UvEditControls() {
  const { uvEdit, transformMode, setTransformMode, setPivotEditMode } = useEditor();

  return (
    <>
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
      <div className="bb-seg" role="group" aria-label="UV operation">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`bb-btn${transformMode === m.id ? ' bb-btn--active' : ''}`}
            title={`${m.label} (${m.key})`}
            onClick={() => {
              setPivotEditMode(false);
              setTransformMode(m.id);
            }}
            {...helpProps(m.help)}
          >
            {m.label}
          </button>
        ))}
      </div>
    </>
  );
}
