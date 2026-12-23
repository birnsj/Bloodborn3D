import { useState } from 'react';
import { PanelSearch } from './PanelSearch.jsx';
import { PanelSearchContext, usePanelSearchFilter } from './usePanelSearchFilter.js';

/** Search at the top of a collapsible inspector; matching sections stay open. */
export function InspectorSearchBody({
  helpId,
  placeholder = 'Search inspector',
  ariaLabel = 'Search inspector',
  children,
}) {
  const [query, setQuery] = useState('');
  const bodyRef = usePanelSearchFilter(query);
  return (
    <PanelSearchContext.Provider value={query}>
      <div className="bb-panel-search-bar">
        <PanelSearch
          value={query}
          onChange={setQuery}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          helpId={helpId}
        />
      </div>
      <div ref={bodyRef}>{children}</div>
    </PanelSearchContext.Provider>
  );
}
