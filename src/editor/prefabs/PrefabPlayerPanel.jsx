import { useEffect, useState } from 'react';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { listCharacters } from '../../io/charactersClient.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

function NumberField({ label, value, onChange, disabled, step = 1 }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <input
        className="bb-input"
        type="number"
        step={step}
        disabled={disabled}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function TransformRow({ prefix, values, disabled, onChange, step = 1 }) {
  return (
    <>
      {['x', 'y', 'z'].map((axis) => (
        <NumberField
          key={`${prefix} ${axis}`}
          label={`${prefix} ${axis.toUpperCase()}`}
          value={values?.[axis] ?? 0}
          disabled={disabled}
          step={step}
          onChange={(next) => onChange(axis, next)}
        />
      ))}
    </>
  );
}

export function PrefabPlayerPanel({
  player,
  disabled,
  controllers = [],
  weapons = [],
  onChange,
  onRemove,
}) {
  const [characters, setCharacters] = useState([]);

  useEffect(() => {
    let cancelled = false;
    void listCharacters()
      .then((result) => {
        if (!cancelled) setCharacters(result?.index?.characters || []);
      })
      .catch(() => {
        if (!cancelled) setCharacters([]);
      });
    return () => { cancelled = true; };
  }, []);

  if (!player) return null;

  const patch = (partial) => onChange?.({ ...player, ...partial });
  const patchAttach = (group, axis, value) => {
    const attach = player.weaponAttach || {};
    patch({
      weaponAttach: {
        ...attach,
        [group]: { ...(attach[group] || {}), [axis]: value },
      },
    });
  };

  return (
    <div className="bb-prefab-editor__player">
      <div className="bb-prefab-editor__section-title">Player</div>
      <label className="bb-field" {...helpProps('world.play.controller')}>
        <span className="bb-field__label">Controller</span>
        <AssetSelect
          disabled={disabled}
          value={player.controllerAssetId || ''}
          assets={controllers}
          leading={[{ value: '', label: 'None' }]}
          onChange={(controllerAssetId) => patch({ controllerAssetId: controllerAssetId || '' })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.playerSpawn.character')}>
        <span className="bb-field__label">Character</span>
        <AssetSelect
          disabled={disabled}
          value={player.characterId || ''}
          assets={characters.map((c) => ({ ...c, kind: 'character' }))}
          leading={[{ value: '', label: 'None' }]}
          onChange={(characterId) => patch({ characterId: characterId || '' })}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Starting Weapon</span>
        <AssetSelect
          disabled={disabled}
          value={player.startingWeaponPrefabId || ''}
          assets={weapons}
          leading={[{ value: '', label: 'None' }]}
          onChange={(startingWeaponPrefabId) => patch({ startingWeaponPrefabId: startingWeaponPrefabId || '' })}
        />
      </label>
      <div className="bb-prefab-editor__section-title">Weapon attachment</div>
      <TransformRow
        prefix="Position"
        values={player.weaponAttach?.position}
        disabled={disabled}
        onChange={(axis, value) => patchAttach('position', axis, value)}
      />
      <TransformRow
        prefix="Rotation"
        values={player.weaponAttach?.rotation}
        disabled={disabled}
        onChange={(axis, value) => patchAttach('rotation', axis, value)}
      />
      <TransformRow
        prefix="Scale"
        values={player.weaponAttach?.scale}
        disabled={disabled}
        step={0.1}
        onChange={(axis, value) => patchAttach('scale', axis, value)}
      />
      {onRemove ? (
        <button type="button" className="bb-btn" disabled={disabled} onClick={onRemove}>
          Remove Player
        </button>
      ) : null}
    </div>
  );
}
