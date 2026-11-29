import {
  CollapsibleGroup,
  CollapsibleGroupToolbar,
} from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/** Details panel chrome with Collapse All (dock tab title comes from dockview). */
export function DetailsPanelShell({
  docked = false,
  showCollapseTools = false,
  children,
}) {
  const chrome = (
    <>
      {!docked ? (
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">Details</span>
        </div>
      ) : null}
      {showCollapseTools ? (
        <div className="bb-details__collapse-bar">
          <CollapsibleGroupToolbar
            mode="collapse"
            className="bb-collapse-group__actions bb-details__collapse-actions"
            collapseHelpProps={helpProps('details.collapseAll')}
          />
        </div>
      ) : null}
      <div className="bb-panel-chrome__body">
        {children}
      </div>
    </>
  );

  return (
    <aside className={`bb-panel-chrome bb-details${docked ? ' bb-panel-chrome--docked' : ''}`}>
      {showCollapseTools ? (
        <CollapsibleGroup showControls={false} storagePrefixes={['details.']}>
          {chrome}
        </CollapsibleGroup>
      ) : chrome}
    </aside>
  );
}
