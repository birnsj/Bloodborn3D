import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WEAPON_FIRE_MODES } from '../../prefabs/weaponPrefab.js';

function NumberField({ label, value, onChange, disabled, step = 1, helpId }) {
  return (
    <label className="bb-field" {...(helpId ? helpProps(helpId) : {})}>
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

function TextField({ label, value, onChange, disabled }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <input
        className="bb-input"
        type="text"
        disabled={disabled}
        value={value || ''}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function PrefabWeaponPanel({ weapon, disabled, onChange }) {
  if (!weapon) return null;
  const patch = (partial) => onChange?.({ ...weapon, ...partial });
  return (
    <div className="bb-prefab-editor__weapon">
      <div className="bb-prefab-editor__section-title">Weapon</div>
      <label className="bb-field">
        <span className="bb-field__label">Fire mode</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={weapon.fireMode || 'semi'}
          aria-label="Fire mode"
          onChange={(e) => patch({ fireMode: e.target.value })}
        >
          {WEAPON_FIRE_MODES.map((mode) => (
            <option key={mode} value={mode}>{mode}</option>
          ))}
        </select>
      </label>
      <NumberField label="Fire rate" value={weapon.fireRate} disabled={disabled} step={0.1} onChange={(fireRate) => patch({ fireRate })} />
      <NumberField label="Damage" value={weapon.damage} disabled={disabled} step={1} onChange={(damage) => patch({ damage })} />
      <NumberField label="Range" value={weapon.range} disabled={disabled} step={1} onChange={(range) => patch({ range })} />
      <NumberField label="Magazine size" value={weapon.magazineSize} disabled={disabled} onChange={(magazineSize) => patch({ magazineSize })} />
      <NumberField label="Ammo" value={weapon.ammo} disabled={disabled} onChange={(ammo) => patch({ ammo })} />
      <NumberField label="Reload seconds" value={weapon.reloadSeconds} disabled={disabled} step={0.1} onChange={(reloadSeconds) => patch({ reloadSeconds })} />
      <TextField label="Fire sound" value={weapon.fireSoundId} disabled={disabled} onChange={(fireSoundId) => patch({ fireSoundId })} />
      <TextField label="Fire animation" value={weapon.fireAnimationId} disabled={disabled} onChange={(fireAnimationId) => patch({ fireAnimationId })} />
      <TextField label="Equip animation" value={weapon.equipAnimationId} disabled={disabled} onChange={(equipAnimationId) => patch({ equipAnimationId })} />
      <TextField label="Reload animation" value={weapon.reloadAnimationId} disabled={disabled} onChange={(reloadAnimationId) => patch({ reloadAnimationId })} />
      <TextField label="Holster animation" value={weapon.holsterAnimationId} disabled={disabled} onChange={(holsterAnimationId) => patch({ holsterAnimationId })} />
      <TextField label="Idle animation" value={weapon.idleAnimationId} disabled={disabled} onChange={(idleAnimationId) => patch({ idleAnimationId })} />
      <TextField label="Reload sound" value={weapon.reloadSoundId} disabled={disabled} onChange={(reloadSoundId) => patch({ reloadSoundId })} />
      <TextField label="Empty sound" value={weapon.emptySoundId} disabled={disabled} onChange={(emptySoundId) => patch({ emptySoundId })} />
      <TextField label="Hit decal" value={weapon.hitDecalMaterialId} disabled={disabled} onChange={(hitDecalMaterialId) => patch({ hitDecalMaterialId })} />
      <label className="bb-field">
        <span className="bb-field__label">Hit Decal Variation</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={weapon.hitDecalVariation || 'fixed'}
          aria-label="Hit Decal Variation"
          onChange={(e) => patch({ hitDecalVariation: e.target.value })}
        >
          <option value="fixed">Fixed</option>
          <option value="cycle">Cycle</option>
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Hit Decal Rotation</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={weapon.hitDecalRotation || 'none'}
          aria-label="Hit Decal Rotation"
          onChange={(e) => patch({ hitDecalRotation: e.target.value })}
        >
          <option value="none">None</option>
          <option value="step">Step</option>
        </select>
      </label>
      <NumberField label="Ragdoll force" value={weapon.npcForce} disabled={disabled} step={0.01} onChange={(npcForce) => patch({ npcForce })} />
    </div>
  );
}
