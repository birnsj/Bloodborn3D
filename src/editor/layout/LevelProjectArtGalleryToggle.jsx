import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';

/** Content Browser head button that shows or hides the Level Editor Project Art gallery. */
export function LevelProjectArtGalleryToggle() {
  const { settings, patchSettings } = useEditorSettings();
  const on = settings.showLevelProjectArt !== false;
  return (
    <button
      type="button"
      className={`bb-btn bb-btn--ghost${on ? ' bb-btn--active' : ''}`}
      aria-pressed={on}
      title={on ? 'Hide Project Art gallery' : 'Show Project Art gallery'}
      onClick={() => patchSettings({ showLevelProjectArt: !on })}
      {...helpProps('settings.showLevelProjectArt')}
    >
      Gallery
    </button>
  );
}
