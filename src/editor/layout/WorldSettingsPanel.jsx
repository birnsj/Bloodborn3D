import { useState } from 'react';
import { WorldSettings } from '../details/WorldSettings.jsx';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { PanelSearchContext, usePanelSearchFilter } from '../../ui/usePanelSearchFilter.js';

/**
 * Dockable World Settings panel (level / ambient / scene / renderer).
 * Used to share the Details panel via chrome buttons; now its own dock tab.
 */
export function WorldSettingsPanel({ docked = false } = {}) {
  const [query, setQuery] = useState('');
  const bodyRef = usePanelSearchFilter(query);
  return (
    <aside className={`bb-panel-chrome bb-details${docked ? ' bb-panel-chrome--docked' : ''}`}>
      {!docked ? (
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">World Settings</span>
        </div>
      ) : null}
      <PanelSearchContext.Provider value={query}>
        <div className="bb-panel-search-bar">
          <PanelSearch
            value={query}
            onChange={setQuery}
            placeholder="Search World Settings"
            ariaLabel="Search World Settings"
            helpId="world.search"
          />
        </div>
        <div className="bb-panel-chrome__body" data-bb-tutorial="panel.worldSettings" ref={bodyRef}>
          <WorldSettings />
        </div>
      </PanelSearchContext.Provider>
    </aside>
  );
}
