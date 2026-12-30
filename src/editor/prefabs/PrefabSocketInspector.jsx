import { AxisInputs } from '../details/scrubFields.jsx';

function axisValues(source, fallback) {
  return {
    x: source?.x ?? fallback,
    y: source?.y ?? fallback,
    z: source?.z ?? fallback,
  };
}

/** Transform fields for the selected prefab socket. */
export function PrefabSocketInspector({ socket, disabled = false, onChange }) {
  if (!socket) return null;

  const patchField = (field, partial) => {
    const fallback = field === 'scale' ? 1 : 0;
    const nextField = { ...socket[field] };
    for (const [axis, value] of Object.entries(partial)) {
      nextField[axis] = Number(value) || fallback;
    }
    onChange?.({ ...socket, [field]: nextField });
  };

  return (
    <div className="bb-owned-map-inspector">
      <p className="bb-muted">{socket.name} socket</p>
      <div className="bb-field-caption">Location</div>
      <AxisInputs
        values={axisValues(socket.position, 0)}
        step={1}
        disabled={disabled}
        onChange={(partial) => patchField('position', partial)}
      />
      <div className="bb-field-caption">Rotation</div>
      <AxisInputs
        values={axisValues(socket.rotation, 0)}
        step={1}
        disabled={disabled}
        onChange={(partial) => patchField('rotation', partial)}
      />
      <div className="bb-field-caption">Scale</div>
      <AxisInputs
        values={axisValues(socket.scale, 1)}
        step={0.1}
        disabled={disabled}
        onChange={(partial) => patchField('scale', partial)}
      />
    </div>
  );
}
