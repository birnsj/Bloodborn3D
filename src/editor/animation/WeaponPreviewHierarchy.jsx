/**
 * Look-only Weapon hierarchy for Motion Shop. Socket editing stays in the Prefab Editor.
 */
export function WeaponPreviewHierarchy({ definition }) {
  if (!definition) return null;
  const actors = Array.isArray(definition.actors) ? definition.actors : [];
  const sockets = Array.isArray(definition.sockets) ? definition.sockets : [];
  return (
    <div className="bb-weapon-preview-hierarchy">
      <div className="bb-weapon-preview-hierarchy__title">{definition.name || 'Weapon'}</div>
      <ul className="bb-weapon-preview-hierarchy__list">
        {actors.map((actor) => (
          <li key={actor.id}>
            <span>{actor.name || actor.id}</span>
            <span className="bb-muted">actor</span>
            {sockets.filter((socket) => socket.parentId === actor.id).map((socket) => (
              <div key={socket.id} className="bb-weapon-preview-hierarchy__socket">
                <span>{socket.name || socket.id}</span>
                <span className="bb-muted">socket</span>
              </div>
            ))}
          </li>
        ))}
        {sockets.filter((socket) => !socket.parentId).map((socket) => (
          <li key={socket.id}>
            <span>{socket.name || socket.id}</span>
            <span className="bb-muted">socket</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
