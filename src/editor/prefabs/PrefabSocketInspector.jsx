import { AxisInputs } from '../details/scrubFields.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

function axisValues(source, fallback) {
  return {
    x: source?.x ?? fallback,
    y: source?.y ?? fallback,
    z: source?.z ?? fallback,
  };
}

/** Transform fields for the selected prefab socket. */
export function PrefabSocketInspector({
  socket,
  disabled = false,
  onChange,
  boneNames = null,
  showBonePicker = false,
}) {
  if (!socket) return null;

  const patchField = (field, partial) => {
    const fallback = field === 'scale' ? 1 : 0;
    const nextField = { ...socket[field] };
    for (const [axis, value] of Object.entries(partial)) {
      nextField[axis] = Number(value) || fallback;
    }
    onChange?.({ ...socket, [field]: nextField });
  };

  const names = Array.isArray(boneNames) ? boneNames : [];
  const currentBone = String(socket.bone || '').trim();
  const boneMissing = Boolean(showBonePicker && currentBone && names.length && !names.includes(currentBone));
  const boneChoices = currentBone && !names.includes(currentBone)
    ? [currentBone, ...names]
    : names;

  return (
    <div className="bb-owned-map-inspector">
      <p className="bb-muted">{socket.name} socket</p>
      {showBonePicker ? (
        <label className="bb-field" {...helpProps('characters.prefabSocketBone')}>
          <span className="bb-field-caption">Bone</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={currentBone}
            onChange={(e) => {
              const bone = String(e.target.value || '').trim();
              const next = { ...socket };
              if (bone) next.bone = bone;
              else delete next.bone;
              onChange?.(next);
            }}
          >
            <option value="">None</option>
            {boneChoices.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
      ) : null}
      {boneMissing ? (
        <p className="bb-muted is-bad">
          Bone “{currentBone}” is not on this character mesh. The assignment is kept.
        </p>
      ) : null}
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
