import { AxisInputs } from '../details/scrubFields.jsx';

function axisValues(source, fallback) {
  return {
    x: source?.x ?? fallback,
    y: source?.y ?? fallback,
    z: source?.z ?? fallback,
  };
}

/** Compact actor list and transform fields for an isolated owned map. */
export function OwnedMapInspector({ session, world, selectedActorIds, showActorList = true }) {
  if (!session || !world) return null;
  const actors = world.actors || [];
  const selected = selectedActorIds?.[0] ? world.getActor(selectedActorIds[0]) : null;

  const patchField = (field, partial) => {
    if (!selected) return;
    const before = selected.transform.toJSON();
    const after = structuredClone(before);
    const fallback = field === 'scale' ? 1 : 0;
    const next = { ...after[field] };
    for (const [axis, value] of Object.entries(partial)) {
      next[axis] = Number(value) || fallback;
    }
    after[field] = next;
    session.commitTransforms([{ actorId: selected.id, before, after }]);
  };

  return (
    <div className="bb-owned-map-inspector">
      {showActorList ? (
        <>
          <p className="bb-field__label">Prefab actors</p>
          <ul className="bb-owned-map-inspector__list">
            {actors.length === 0 ? <li className="bb-muted">No actors yet. Drop a mesh, prefab, or FX.</li> : null}
            {actors.map((actor) => (
              <li key={actor.id}>
                <button
                  type="button"
                  className={`bb-btn${selectedActorIds?.includes(actor.id) ? ' bb-btn--primary' : ''}`}
                  onClick={() => session.selectActor(actor.id)}
                >
                  {actor.name || actor.id}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {selected ? (
        <div>
          <p className="bb-muted">{selected.name}</p>
          <div className="bb-field-caption">Location</div>
          <AxisInputs
            values={axisValues(selected.transform.position, 0)}
            step={1}
            onChange={(partial) => patchField('position', partial)}
          />
          <div className="bb-field-caption">Rotation</div>
          <AxisInputs
            values={axisValues(selected.transform.rotation, 0)}
            step={1}
            onChange={(partial) => patchField('rotation', partial)}
          />
          <div className="bb-field-caption">Scale</div>
          <AxisInputs
            values={axisValues(selected.transform.scale, 1)}
            step={0.1}
            onChange={(partial) => patchField('scale', partial)}
          />
        </div>
      ) : null}
    </div>
  );
}
