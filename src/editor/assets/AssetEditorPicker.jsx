import { AssetSelect } from './AssetSelect.jsx';

/**
 * Drop-down of assets for an editor window. The closed control and the open list
 * show each asset's Content Browser thumbnail. A single picker keeps the window
 * flat (no list or search card) and matches the Texture Editor's flat sidebar.
 * Plain controls only: the window chrome carries no hover help.
 */
export function AssetEditorPicker({
  items,
  selectedId,
  onSelect,
  label = 'Asset',
  emptyText = 'None',
}) {
  return (
    <label className="bb-asset-editor-picker">
      <span className="bb-asset-editor-picker__label">{label}</span>
      <AssetSelect
        value={selectedId || ''}
        assets={items}
        disabled={items.length === 0}
        emptyLabel={emptyText}
        leading={items.length === 0 ? [{ value: '', label: emptyText }] : []}
        onChange={(id) => onSelect?.(id)}
      />
    </label>
  );
}
