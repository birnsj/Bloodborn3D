import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { promptCreateFolder } from '../promptCreateFolder.js';

export function HierarchyDetailsSection({
  selectedActor,
  selectedActorIds,
  world,
  disabled,
  reparentSelected,
  setSelectedActorFlags,
  assignSelectedToAuthoringLayer,
  createCell,
  assignSelectedToCell,
  prompt,
}) {
  return (
    <Collapsible title="Hierarchy" storageKey="details.hierarchy">
      <label className="bb-field" {...helpProps('details.parent')}>
        <span className="bb-field__label">Parent</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={selectedActor.parentId || ''}
          onChange={(e) => reparentSelected(e.target.value || null)}
        >
          <option value="">(world root)</option>
          {(world?.actors || [])
            .filter((a) => a.id !== selectedActor.id)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}{a.getComponent('Cell') ? ' [Folder]' : ''}
              </option>
            ))}
          {(world?.sockets || []).map((socket) => (
            <option key={socket.id} value={socket.id}>
              {socket.name || socket.id}
            </option>
          ))}
        </select>
      </label>
      <label className="bb-field" {...helpProps('details.visible')}>
        <span className="bb-field__label">Visible</span>
        <input
          type="checkbox"
          disabled={disabled}
          checked={selectedActor.visible !== false}
          onChange={(e) => setSelectedActorFlags({ visible: e.target.checked })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.locked')}>
        <span className="bb-field__label">Locked</span>
        <input
          type="checkbox"
          disabled={disabled}
          checked={Boolean(selectedActor.locked)}
          onChange={(e) => setSelectedActorFlags({ locked: e.target.checked })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.authoringLayer')}>
        <span className="bb-field__label">Authoring Layer</span>
        <select
          className="bb-select"
          disabled={disabled || !(world?.authoringLayers?.layers?.length)}
          value={
            selectedActor.authoringLayerId
            || world?.authoringLayers?.activeLayerId
            || world?.authoringLayers?.layers?.[0]?.id
            || ''
          }
          onChange={(e) => {
            const id = e.target.value || null;
            if (id) assignSelectedToAuthoringLayer(id);
          }}
        >
          {(world?.authoringLayers?.layers || []).map((layer) => (
            <option key={layer.id} value={layer.id}>{layer.name}</option>
          ))}
        </select>
      </label>
      <div className="bb-details-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => { void promptCreateFolder(prompt, createCell); }}
          {...helpProps('details.newCell', disabled ? 'Unavailable during Play mode.' : null)}
        >
          New Folder
        </button>
        {selectedActor.getComponent('Cell') && selectedActorIds.length > 1 && (
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => assignSelectedToCell(selectedActor.id)}
            {...helpProps('details.parentSelection', disabled ? 'Unavailable during Play mode.' : null)}
          >
            Add to Folder
          </button>
        )}
      </div>
      <p className="bb-muted">Transform values below are local (relative to parent).</p>
    </Collapsible>
  );
}
