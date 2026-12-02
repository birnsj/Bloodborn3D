/**
 * Drop-down of assets for an editor window. A single select keeps the window flat
 * (no list or search card) and matches the Texture Editor's flat sidebar.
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
      <select
        className="bb-select"
        value={selectedId || ''}
        disabled={items.length === 0}
        onChange={(e) => onSelect?.(e.target.value)}
      >
        {items.length === 0 && <option value="">{emptyText}</option>}
        {items.map((item) => (
          <option key={item.id} value={item.id}>{item.name || item.id}</option>
        ))}
      </select>
    </label>
  );
}
