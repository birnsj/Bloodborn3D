import { AskComposer } from './AskComposer.jsx';

/** Level dock host (optional). Prefer the floating Ask panel. */
export function AskChatgptDockPanel() {
  return (
    <div className="bb-dock-panel bb-dock-panel--ask">
      <div data-bb-tutorial="panel.askChatgpt" className="bb-dock-panel__fill">
        <AskComposer variant="dock" />
      </div>
    </div>
  );
}
