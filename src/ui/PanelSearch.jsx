import { IconSearch } from './icons.jsx';
import { helpProps } from './hoverHelp/helpProps.js';

/** Shared search field used at the top of list panels. */
export function PanelSearch({
  value,
  onChange,
  placeholder = 'Search',
  disabled = false,
  helpId = null,
  ariaLabel = 'Search',
  className = '',
}) {
  return (
    <div className={`bb-search bb-panel-search${className ? ` ${className}` : ''}`}>
      <span className="bb-search__icon"><IconSearch /></span>
      <input
        className="bb-input bb-input--search"
        type="search"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange?.(e.target.value)}
        {...(helpId ? helpProps(helpId) : {})}
      />
    </div>
  );
}
