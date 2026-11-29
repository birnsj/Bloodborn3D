import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

export function PrefabDetailsSection({
  selectedActor,
  disabled,
  prompt,
  getPrefabDefinitionSync,
  recordSelectedPrefabOverride,
  revertSelectedPrefabOverride,
  applyPrefabSourceUpdate,
  updatePrefabAssetFromSelection,
  unpackSelectedPrefab,
  createPrefabFromSelection,
}) {
  return (
    <Collapsible title="Prefab" storageKey="details.prefab">
      {selectedActor.prefab?.prefabId ? (
        <>
          <p className="bb-muted">
            Source: {selectedActor.prefab.prefabId}
            {selectedActor.prefab.isRoot ? ' · root' : ''}
          </p>
          <p className="bb-muted">
            Instance: {selectedActor.prefab.instanceId || '—'}
          </p>
          <p className="bb-muted">
            Template: {selectedActor.prefab.templateId || '—'}
          </p>
          {selectedActor.prefab.isRoot && (
            <p className="bb-muted">
              Overrides: {Object.keys(selectedActor.prefab.overrides || {}).length}
            </p>
          )}
          <div className="bb-details-actions">
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={() => recordSelectedPrefabOverride()}
              title="Store current differences from source as instance overrides"
              {...helpProps('details.prefab.record', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Record Override
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={() => revertSelectedPrefabOverride()}
              title="Clear overrides for this template and resync from source"
              {...helpProps('details.prefab.revert', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Revert Override
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={() => applyPrefabSourceUpdate(selectedActor.prefab.prefabId)}
              {...helpProps('details.prefab.apply', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Apply Source
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={() => updatePrefabAssetFromSelection()}
              {...helpProps('details.prefab.update', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Update Source
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={() => unpackSelectedPrefab()}
              {...helpProps('details.prefab.unpack', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Unpack
            </button>
          </div>
          {!getPrefabDefinitionSync?.(selectedActor.prefab.prefabId) && (
            <p className="bb-muted">Source asset not loaded in Content Browser yet.</p>
          )}
        </>
      ) : (
        <>
          <p className="bb-muted">Not a prefab instance.</p>
          <div className="bb-details-actions">
            <button
              type="button"
              className="bb-btn"
              disabled={disabled}
              onClick={async () => {
                const name = await prompt('Prefab name', {
                  title: 'Create Prefab',
                  initialValue: selectedActor.name || 'Prefab',
                });
                if (name?.trim()) createPrefabFromSelection(name.trim());
              }}
              {...helpProps('details.prefab.create', disabled ? 'Unavailable during Play mode.' : null)}
            >
              Create Prefab From Selection
            </button>
          </div>
        </>
      )}
    </Collapsible>
  );
}
