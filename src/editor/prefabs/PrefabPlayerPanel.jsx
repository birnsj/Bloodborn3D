import { useEffect, useState } from 'react';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { listCharacters } from '../../io/charactersClient.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { AxisInputs } from '../details/scrubFields.jsx';

function axisValues(source, fallback) {
  return {
    x: source?.x ?? fallback,
    y: source?.y ?? fallback,
    z: source?.z ?? fallback,
  };
}

export function PrefabPlayerPanel({
  player,
  disabled,
  controllers = [],
  weapons = [],
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
  onRemove,
  removeLabel = 'Remove Player',
  showDropWeapon = false,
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
  const commitPatch = (partial) => {
    const next = { ...player, ...partial };
    if (onCommit) onCommit(next);
    else onChange?.(next);
  };
  const attachGesture = {
    onGestureStart,
    onCommit: onCommit ? () => onCommit() : undefined,
    onCancel,
  };
  const patchAttach = (group, partial) => {
    const attach = player.weaponAttach || {};
    const fallback = group === 'scale' ? 1 : 0;
    const next = { ...(attach[group] || {}) };
    for (const [axis, value] of Object.entries(partial)) {
      next[axis] = Number(value);
      if (!Number.isFinite(next[axis])) next[axis] = fallback;
    }
    patch({
      weaponAttach: {
        ...attach,
        [group]: next,
      },
    });
  };

  return (
    <div className="bb-prefab-editor__player">
      <label className="bb-field" {...helpProps('world.play.controller')}>
        <span className="bb-field__label">Controller</span>
        <AssetSelect
          disabled={disabled}
          value={player.controllerAssetId || ''}
          assets={controllers}
          leading={[{ value: '', label: 'None' }]}
          onChange={(controllerAssetId) => commitPatch({ controllerAssetId: controllerAssetId || '' })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.playerSpawn.character')}>
        <span className="bb-field__label">Character</span>
        <AssetSelect
          disabled={disabled}
          value={player.characterId || ''}
          assets={characters.map((c) => ({ ...c, kind: 'character' }))}
          leading={[{ value: '', label: 'None' }]}
          onChange={(characterId) => commitPatch({ characterId: characterId || '' })}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Starting Weapon</span>
        <AssetSelect
          disabled={disabled}
          value={player.startingWeaponPrefabId || ''}
          assets={weapons}
          leading={[{ value: '', label: 'None' }]}
          onChange={(startingWeaponPrefabId) => commitPatch({ startingWeaponPrefabId: startingWeaponPrefabId || '' })}
        />
      </label>
      {showDropWeapon ? (
        <label className="bb-field">
          <span className="bb-field__label">Drop Weapon on Death</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={player.dropWeaponOnDeath !== false}
            aria-label="Drop Weapon on Death"
            onChange={(e) => commitPatch({ dropWeaponOnDeath: e.target.checked })}
          />
        </label>
      ) : null}
      <div className="bb-prefab-editor__section-title">Weapon attachment</div>
      <div className="bb-field-caption">Location</div>
      <AxisInputs
        values={axisValues(player.weaponAttach?.position, 0)}
        step={1}
        disabled={disabled}
        onChange={(partial) => patchAttach('position', partial)}
        {...attachGesture}
      />
      <div className="bb-field-caption">Rotation</div>
      <AxisInputs
        values={axisValues(player.weaponAttach?.rotation, 0)}
        step={1}
        disabled={disabled}
        onChange={(partial) => patchAttach('rotation', partial)}
        {...attachGesture}
      />
      <div className="bb-field-caption">Scale</div>
      <AxisInputs
        values={axisValues(player.weaponAttach?.scale, 1)}
        step={0.1}
        disabled={disabled}
        onChange={(partial) => patchAttach('scale', partial)}
        {...attachGesture}
      />
      {onRemove ? (
        <button type="button" className="bb-btn" disabled={disabled} onClick={onRemove}>
          {removeLabel}
        </button>
      ) : null}
    </div>
  );
}
