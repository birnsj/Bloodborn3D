import { Collapsible } from '../../ui/Collapsible.jsx';
import { settingsTextMatch } from '../editorSettingsSearch.js';
import {
  GAME_VIEW_HIDE_ITEMS,
  clampGameViewHide,
} from '../../runtime/viewport/gameViewHide.js';

function CheckRow({ label, hint, searchQuery = '', checked, onChange }) {
  if (!settingsTextMatch(searchQuery, label, hint)) return null;
  return (
    <label className="bb-settings__row bb-settings__row--check">
      <span className="bb-settings__label">
        {label}
        {hint ? <span className="bb-settings__hint">{hint}</span> : null}
      </span>
      <span className="bb-settings__control bb-settings__control--check">
        <input
          type="checkbox"
          className="bb-settings__check"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      </span>
    </label>
  );
}

/** Settings → Game View: which helpers G hides. Selection chrome stays. */
export function GameViewSettingsSection({
  settings,
  patchSettings,
  searchQuery = '',
  forceOpen = null,
}) {
  const hide = clampGameViewHide(settings?.gameViewHide);
  return (
    <Collapsible
      title="Game View"
      storageKey="settings.gameView"
      defaultOpen
      forceOpen={forceOpen}
    >
      {settingsTextMatch(
        searchQuery,
        'Game View',
        'G hides editor helpers. Selection gizmo, bounds, and tint stay. Uncheck a row to keep that helper visible in Game View.',
      ) ? (
        <p className="bb-settings__hint">
          G hides the checked helpers. Selection gizmo, bounds, and tint stay. Uncheck a row to keep that helper visible in Game View.
        </p>
      ) : null}
      {GAME_VIEW_HIDE_ITEMS.map((item) => (
        <CheckRow
          key={item.key}
          searchQuery={searchQuery}
          label={item.label}
          hint={item.hint}
          checked={hide[item.key] !== false}
          onChange={(checked) => patchSettings({
            gameViewHide: { ...hide, [item.key]: checked },
          })}
        />
      ))}
    </Collapsible>
  );
}
