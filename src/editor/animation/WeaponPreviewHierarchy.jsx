import { WEAPON_CLIP_ANIM_ROOT } from '../../animation/weaponClipKeys.js';

/**
 * Selectable Weapon hierarchy for Motion Shop.
 * Socket editing stays in the Prefab Editor.
 */
export function WeaponPreviewHierarchy({
  definition,
  selectedPartId = null,
  onSelectPart = null,
}) {
  if (!definition) return null;
  const actors = Array.isArray(definition.actors) ? definition.actors : [];
  const sockets = Array.isArray(definition.sockets) ? definition.sockets : [];
  const select = (id) => onSelectPart?.(id);

  return (
    <div className="bb-weapon-preview-hierarchy">
      <button
        type="button"
        className={`bb-weapon-preview-hierarchy__title${selectedPartId === WEAPON_CLIP_ANIM_ROOT ? ' is-selected' : ''}`}
        onClick={() => select(WEAPON_CLIP_ANIM_ROOT)}
      >
        {definition.name || 'Weapon'}
      </button>
      <ul className="bb-weapon-preview-hierarchy__list">
        {actors.map((actor) => (
          <li key={actor.id}>
            <button
              type="button"
              className={`bb-weapon-preview-hierarchy__row${selectedPartId === actor.id ? ' is-selected' : ''}`}
              onClick={() => select(actor.id)}
            >
              <span>{actor.name || actor.id}</span>
              <span className="bb-muted">actor</span>
            </button>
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
