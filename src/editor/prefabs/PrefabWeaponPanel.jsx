import { useEffect, useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { HIT_DECAL_NONE } from '../../materials/hitDecalDefaults.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { listAnimations } from '../../io/animationsClient.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { WEAPON_FIRE_MODES } from '../../prefabs/weaponPrefab.js';

function catalogAssets(registry, kind) {
  return listByKind(registry, kind)
    .map((entry) => toCatalogAsset(entry))
    .filter(Boolean)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

function NumberField({
  label,
  value,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
  disabled,
  step = 1,
  helpId,
}) {
  return (
    <label className="bb-field" {...(helpId ? helpProps(helpId) : {})}>
      <span className="bb-field__label">{label}</span>
      <ScrubNumberInput
        step={step}
        disabled={disabled}
        value={value}
        aria-label={label}
        onChange={onChange}
        onCommit={onCommit}
        onGestureStart={onGestureStart}
        onCancel={onCancel}
      />
    </label>
  );
}

function AssetField({ label, value, assets, disabled, onChange, leading }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <AssetSelect
        disabled={disabled}
        value={value || ''}
        assets={assets}
        leading={leading}
        ariaLabel={label}
        onChange={(id) => onChange(id || '')}
      />
    </label>
  );
}

export function PrefabWeaponPanel({
  weapon,
  disabled,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
}) {
  const { registry } = useAssetBrowser();
  const [animations, setAnimations] = useState([]);

  useEffect(() => {
    let cancelled = false;
    void listAnimations()
      .then((result) => {
        if (!cancelled) setAnimations(result?.index?.animations || []);
      })
      .catch(() => {
        if (!cancelled) setAnimations([]);
      });
    return () => { cancelled = true; };
  }, []);

  const sounds = useMemo(() => catalogAssets(registry, ASSET_KINDS.audio), [registry]);
  const materials = useMemo(() => catalogAssets(registry, ASSET_KINDS.material), [registry]);
  const particles = useMemo(() => catalogAssets(registry, ASSET_KINDS.particle), [registry]);
  const animationAssets = useMemo(
    () => (animations || []).map((entry) => ({ ...entry, kind: 'animation' })),
    [animations],
  );

  if (!weapon) return null;
  const patch = (partial) => onChange?.({ ...weapon, ...partial });
  const commitPatch = (partial) => {
    const next = { ...weapon, ...partial };
    if (onCommit) onCommit(next);
    else onChange?.(next);
  };
  const numberProps = {
    disabled,
    onCommit: onCommit ? () => onCommit() : undefined,
    onGestureStart,
    onCancel,
  };
  const noneLead = [{ value: '', label: 'None' }];
  const hitDecalValue = weapon.hitDecalMaterialId === HIT_DECAL_NONE
    ? HIT_DECAL_NONE
    : (weapon.hitDecalMaterialId || '');

  return (
    <div className="bb-prefab-editor__weapon">
      <label className="bb-field">
        <span className="bb-field__label">Fire mode</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={weapon.fireMode || 'semi'}
          aria-label="Fire mode"
          onChange={(e) => commitPatch({ fireMode: e.target.value })}
        >
          {WEAPON_FIRE_MODES.map((mode) => (
            <option key={mode} value={mode}>{mode}</option>
          ))}
        </select>
      </label>
      <NumberField label="Fire rate" value={weapon.fireRate} step={0.1} onChange={(fireRate) => patch({ fireRate })} {...numberProps} />
      <NumberField label="Damage" value={weapon.damage} step={1} onChange={(damage) => patch({ damage })} {...numberProps} />
      <NumberField label="Range" value={weapon.range} step={1} onChange={(range) => patch({ range })} {...numberProps} />
      <NumberField label="Magazine size" value={weapon.magazineSize} onChange={(magazineSize) => patch({ magazineSize })} {...numberProps} />
      <NumberField label="Ammo" value={weapon.ammo} onChange={(ammo) => patch({ ammo })} {...numberProps} />
      <NumberField label="Reload seconds" value={weapon.reloadSeconds} step={0.1} onChange={(reloadSeconds) => patch({ reloadSeconds })} {...numberProps} />
      <AssetField label="Fire sound" value={weapon.fireSoundId} assets={sounds} disabled={disabled} leading={noneLead} onChange={(fireSoundId) => commitPatch({ fireSoundId })} />
      <AssetField label="Fire animation" value={weapon.fireAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(fireAnimationId) => commitPatch({ fireAnimationId })} />
      <AssetField label="Equip animation" value={weapon.equipAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(equipAnimationId) => commitPatch({ equipAnimationId })} />
      <AssetField label="Reload animation" value={weapon.reloadAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(reloadAnimationId) => commitPatch({ reloadAnimationId })} />
      <AssetField label="Holster animation" value={weapon.holsterAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(holsterAnimationId) => commitPatch({ holsterAnimationId })} />
      <AssetField label="Idle animation" value={weapon.idleAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(idleAnimationId) => commitPatch({ idleAnimationId })} />
      <AssetField label="Walk animation" value={weapon.walkAnimationId} assets={animationAssets} disabled={disabled} leading={noneLead} onChange={(walkAnimationId) => commitPatch({ walkAnimationId })} />
      <NumberField label="Aim zoom" value={weapon.aimZoom ?? 1.25} step={0.05} onChange={(aimZoom) => patch({ aimZoom })} {...numberProps} />
      <NumberField label="Aim time" value={weapon.aimSeconds ?? 0.18} step={0.01} onChange={(aimSeconds) => patch({ aimSeconds })} {...numberProps} />
      <AssetField label="Muzzle flash" value={weapon.muzzleFlashParticleAssetId} assets={particles} disabled={disabled} leading={noneLead} onChange={(muzzleFlashParticleAssetId) => commitPatch({ muzzleFlashParticleAssetId })} />
      <label className="bb-field">
        <span className="bb-field__label">Flash light color</span>
        <input
          className="bb-input"
          type="color"
          aria-label="Flash light color"
          disabled={disabled}
          value={weapon.muzzleLightColor || '#ffb45a'}
          onFocus={() => onGestureStart?.()}
          onChange={(e) => patch({ muzzleLightColor: e.target.value })}
          onBlur={() => onCommit?.()}
        />
      </label>
      <NumberField label="Flash light brightness" value={weapon.muzzleLightIntensity ?? 0} step={0.5} onChange={(muzzleLightIntensity) => patch({ muzzleLightIntensity })} {...numberProps} />
      <NumberField label="Flash light range" value={weapon.muzzleLightRange ?? 600} step={10} onChange={(muzzleLightRange) => patch({ muzzleLightRange })} {...numberProps} />
      <AssetField label="Reload sound" value={weapon.reloadSoundId} assets={sounds} disabled={disabled} leading={noneLead} onChange={(reloadSoundId) => commitPatch({ reloadSoundId })} />
      <AssetField label="Empty sound" value={weapon.emptySoundId} assets={sounds} disabled={disabled} leading={noneLead} onChange={(emptySoundId) => commitPatch({ emptySoundId })} />
      <label className="bb-field">
        <span className="bb-field__label">Hit decal</span>
        <AssetSelect
          disabled={disabled}
          value={hitDecalValue}
          assets={materials}
          leading={[
            { value: '', label: 'Default weapon hole' },
            { value: HIT_DECAL_NONE, label: '(none)' },
          ]}
          ariaLabel="Hit decal"
          onChange={(hitDecalMaterialId) => commitPatch({ hitDecalMaterialId: hitDecalMaterialId || '' })}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Hit Decal Variation</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={weapon.hitDecalVariation || 'fixed'}
          aria-label="Hit Decal Variation"
          onChange={(e) => commitPatch({ hitDecalVariation: e.target.value })}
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
          onChange={(e) => commitPatch({ hitDecalRotation: e.target.value })}
        >
          <option value="none">None</option>
          <option value="step">Step</option>
        </select>
      </label>
      <NumberField label="Ragdoll force" value={weapon.npcForce} step={0.01} onChange={(npcForce) => patch({ npcForce })} {...numberProps} />
    </div>
  );
}
