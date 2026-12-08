/**
 * Body for File → Open Level: scrollable level list (no panel hover help).
 */

/**
 * @param {{
 *   levels: string[],
 *   currentLevel?: string,
 *   selected: string,
 *   onSelect: (name: string) => void,
 *   onSubmit?: () => void,
 * }} props
 */
export function OpenLevelPickerFields({
  levels,
  currentLevel = '',
  selected,
  onSelect,
  onSubmit,
}) {
  return (
    <div className="bb-open-level-picker">
      <div className="bb-open-level-picker__list" role="listbox" aria-label="Levels">
        {levels.map((name) => {
          const isCurrent = name === currentLevel;
          const isSelected = name === selected;
          return (
            <button
              key={name}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`bb-open-level-picker__item${isSelected ? ' is-selected' : ''}`}
              onClick={() => onSelect(name)}
              onDoubleClick={() => {
                onSelect(name);
                onSubmit?.();
              }}
            >
              <span className="bb-open-level-picker__name">{name}</span>
              {isCurrent ? <span className="bb-muted">current</span> : null}
            </button>
          );
        })}
      </div>
      <p className="bb-muted bb-open-level-picker__hint">Double-click a level to open it.</p>
    </div>
  );
}
