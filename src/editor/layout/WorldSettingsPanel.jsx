import { WorldSettings } from '../details/WorldSettings.jsx';

/**
 * Dockable World Settings panel (level / ambient / scene / renderer).
 * Used to share the Details panel via chrome buttons; now its own dock tab.
 */
export function WorldSettingsPanel({ docked = false } = {}) {
  return (
    <aside className={`bb-panel-chrome bb-details${docked ? ' bb-panel-chrome--docked' : ''}`}>
      {!docked ? (
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">World Settings</span>
        </div>
      ) : null}
      <div className="bb-panel-chrome__body" data-bb-tutorial="panel.worldSettings">
        <WorldSettings />
      </div>
    </aside>
  );
}
