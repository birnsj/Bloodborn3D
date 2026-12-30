import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

const AXES = ['x', 'y', 'z'];

/** Transform fields for the selected prefab socket. */
export function PrefabSocketInspector({ socket, disabled = false, onChange }) {
  if (!socket) return null;

  const patchAxis = (field, axis, value) => {
    const next = {
      ...socket,
      [field]: { ...socket[field], [axis]: Number(value) || (field === 'scale' ? 1 : 0) },
    };
    onChange?.(next);
  };

  return (
    <div className="bb-owned-map-inspector">
      <p className="bb-muted">{socket.name} socket</p>
      {['position', 'rotation', 'scale'].map((field) => (
        <div key={field} className="bb-skybox-editor__row-actions">
          {AXES.map((axis) => (
            <label key={`${field}-${axis}`} className="bb-field">
              <span className="bb-field__label">{field[0].toUpperCase()}{axis.toUpperCase()}</span>
              <ScrubNumberInput
                value={socket[field]?.[axis] ?? (field === 'scale' ? 1 : 0)}
                step={1}
                disabled={disabled}
                onChange={(v) => patchAxis(field, axis, v)}
              />
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
