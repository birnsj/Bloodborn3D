import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

const AXES = ['x', 'y', 'z'];

/** Compact actor list and transform fields for an isolated owned map. */
export function OwnedMapInspector({ session, world, selectedActorIds, showActorList = true }) {
  if (!session || !world) return null;
  const actors = world.actors || [];
  const selected = selectedActorIds?.[0] ? world.getActor(selectedActorIds[0]) : null;

  const patchAxis = (field, axis, value) => {
    if (!selected) return;
    const before = selected.transform.toJSON();
    const after = structuredClone(before);
    after[field] = { ...after[field], [axis]: Number(value) || 0 };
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
          {['position', 'rotation', 'scale'].map((field) => (
            <div key={field} className="bb-skybox-editor__row-actions">
              {AXES.map((axis) => (
                <label key={`${field}-${axis}`} className="bb-field">
                  <span className="bb-field__label">{field[0].toUpperCase()}{axis.toUpperCase()}</span>
                  <ScrubNumberInput
                    value={selected.transform[field]?.[axis] ?? (field === 'scale' ? 1 : 0)}
                    step={field === 'rotation' ? 1 : 1}
                    onChange={(v) => patchAxis(field, axis, v)}
                  />
                </label>
              ))}
            </div>
          ))}
          <button type="button" className="bb-btn" onClick={() => session.deleteSelected()}>
            Delete selected
          </button>
        </div>
      ) : null}
    </div>
  );
}
