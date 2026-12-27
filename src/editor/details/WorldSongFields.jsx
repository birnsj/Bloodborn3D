import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

/** World Settings song picker. No music stays silent in Play and the player. */
export function WorldSongFields({
  play,
  songs,
  disabled = false,
  onChange,
}) {
  const songId = play?.songAssetId || '';
  const looping = play?.songLoop !== false;
  return (
    <>
      <label className="bb-field" {...helpProps('world.song')}>
        <span className="bb-field__label">Song</span>
        <AssetSelect
          disabled={disabled}
          value={songId}
          assets={songs}
          leading={[{ value: '', label: 'No music' }]}
          ariaLabel="Song"
          onChange={(id) => onChange?.({ songAssetId: id || '' })}
        />
      </label>
      <label className="bb-field bb-field--row" {...helpProps('world.songLoop')}>
        <input
          type="checkbox"
          aria-label="Loop"
          checked={looping}
          disabled={disabled || !songId}
          onChange={(e) => onChange?.({ songLoop: e.target.checked })}
        />
        <span className="bb-field__label">Loop</span>
      </label>
    </>
  );
}
