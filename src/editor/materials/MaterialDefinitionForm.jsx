import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  MATERIAL_SHADING_MODELS,
  MATERIAL_SIDES,
  normalizeMaterialDefinition,
} from '../../materials/MaterialDefinition.js';
import {
  DEFAULT_HIT_DECAL_WEAPON_ID,
  HIT_DECAL_ROTATIONS,
  HIT_DECAL_VARIATIONS,
  WEAPON_HIT_DECAL_PREFAB_IDS,
} from '../../materials/hitDecalDefaults.js';
import { HIT_PARTICLE_NONE } from '../../materials/hitParticleDefaults.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import {
  DEFAULT_MAP_CHANNELS,
  MAP_ID_TO_CHANNEL_KEY,
  normalizeMapChannels,
} from '../../assets/textureUvChannels.js';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useAssetReferences } from '../assets/useAssetReferences.js';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import {
  NAVIGATE_TO_ASSET_FOLDER_LABEL,
  OPEN_IN_EXPLORER_LABEL,
  requestRevealAssetFolder,
  requestRevealAssetInExplorer,
} from '../assets/revealAssetFolder.js';
import {
  editImage,
  imageAssetMenuItems,
  imageSourceFromAsset,
} from '../imageEdit/imageEditLaunch.js';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import {
  dataTransferHasTexture,
  textureIdFromDataTransfer,
} from './materialMapDrop.js';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import { pinMaterialAiChosenTexture } from '../aiAuthoring/aiAuthoringChosenAsset.js';
import {
  buildMaterialAiMessages,
  parseAndValidateMaterialAi,
} from '../../materials/materialAiPrompt.js';

const SHADING_LABELS = {
  standard: 'Standard (PBR)',
  physical: 'Physical',
  basic: 'Basic (unlit)',
  toon: 'Toon',
  matcap: 'Matcap',
};

/**
 * Shared material property form (Batch 2).
 * Edits a draft object via onChange — does not persist.
 *
 * Optional gesture hooks coalesce numeric scrub into one draft-history entry:
 * onGestureBegin / onGestureCommit / onGestureCancel (Materials workspace undo).
 */
export function MaterialDefinitionForm({
  draft,
  onChange,
  disabled = false,
  onGestureBegin,
  onGestureCommit,
  onGestureCancel,
  // An instance always uses its parent's shading model, so that one field is locked.
  isInstance = false,
}) {
  const {
    registry,
    selectAsset,
    notify,
  } = useAssetBrowser();
  const { openFromEvent } = useEditorContextMenu();
  const { referencesMenuItem } = useAssetReferences();
  const { sendTexture } = useSendToWhiteboard();
  const [mapDropField, setMapDropField] = useState(null);
  const [aiTextureId, setAiTextureId] = useState('');
  const textures = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const sounds = useMemo(
    () => listByKind(registry, ASSET_KINDS.audio)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const materials = useMemo(
    () => listByKind(registry, ASSET_KINDS.material)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const particles = useMemo(
    () => listByKind(registry, ASSET_KINDS.particle)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const textureById = useMemo(() => {
    const map = new Map();
    for (const tex of textures) map.set(tex.id, tex);
    return map;
  }, [textures]);
  const textureIdSet = useMemo(() => new Set(textureById.keys()), [textureById]);
  const draftRef = useRef(draft);
  useLayoutEffect(() => {
    draftRef.current = draft;
  });

  const patch = useCallback((partial) => {
    if (disabled || !onChange || !draftRef.current) return;
    onChange(normalizeMaterialDefinition({ ...draftRef.current, ...partial }));
  }, [disabled, onChange]);

  const resetGroup = useCallback((defaults) => {
    patch(defaults);
  }, [patch]);

  const onMapDragOver = useCallback((event, field) => {
    if (disabled || !dataTransferHasTexture(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setMapDropField(field);
  }, [disabled]);

  const onMapDragLeave = useCallback((event, field) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setMapDropField((prev) => (prev === field ? null : prev));
  }, []);

  const onMapDrop = useCallback((event, field) => {
    event.preventDefault();
    setMapDropField(null);
    if (disabled) return;
    const id = textureIdFromDataTransfer(event.dataTransfer, textureIdSet);
    if (!id) return;
    patch({ [field]: id });
  }, [disabled, patch, textureIdSet]);

  const openMapTexture = useCallback((asset) => {
    const source = imageSourceFromAsset(asset);
    if (!source) {
      notify?.('This texture cannot be opened in the Image Editor (compressed or HDR).');
      return;
    }
    editImage(source);
  }, [notify]);

  const openMapThumbMenu = useCallback((event, {
    field, label, selected, selectedId,
  }) => {
    suppressNativeImageMenu(event);
    if (!selected) {
      openFromEvent(event, [
        {
          id: 'empty',
          label: 'No texture assigned',
          disabled: true,
          onSelect: () => {},
        },
      ]);
      return;
    }
    openFromEvent(event, [
      ...imageAssetMenuItems(selected, {
        onSendToWhiteboard: sendTexture,
      }),
      { id: 'sep-edit', separator: true },
      {
        id: 'clear',
        label: `Clear ${label}`,
        disabled,
        danger: true,
        onSelect: () => patch({ [field]: null }),
      },
      {
        id: 'select',
        label: 'Select in Content Browser',
        onSelect: () => selectAsset?.(selectedId),
      },
      {
        id: 'navigate-folder',
        label: NAVIGATE_TO_ASSET_FOLDER_LABEL,
        onSelect: () => requestRevealAssetFolder(selectedId),
      },
      {
        id: 'open-in-explorer',
        label: OPEN_IN_EXPLORER_LABEL,
        onSelect: () => requestRevealAssetInExplorer(selectedId),
      },
      referencesMenuItem(selectedId),
    ]);
  }, [
    openFromEvent,
    sendTexture,
    disabled,
    patch,
    selectAsset,
    referencesMenuItem,
  ]);

  if (!draft) {
    return <p className="bb-muted">No material selected.</p>;
  }

  const model = draft.shadingModel || 'standard';
  const isPbr = model === 'standard' || model === 'physical';
  const isPhysical = model === 'physical';
  const isBasic = model === 'basic';
  const isToon = model === 'toon';
  const isMatcap = model === 'matcap';

  const soundSelect = (label, field) => (
    <label className="bb-field" key={field}>
      <span className="bb-field__label">{label}</span>
      <AssetSelect
        disabled={disabled}
        value={draft[field] || ''}
        assets={sounds}
        leading={[{ value: '', label: '(none)' }]}
        ariaLabel={label}
        onChange={(id) => patch({ [field]: id || null })}
      />
    </label>
  );

  const textureSelect = (label, field, helpId) => {
    const selectedId = draft[field] || '';
    const selected = selectedId ? textureById.get(selectedId) : null;
    const dropActive = mapDropField === field;
    return (
      <div
        className="bb-field bb-material-def__map-field"
        key={field}
        {...(helpId ? helpProps(helpId) : helpProps('materials.mapDrop'))}
      >
        <span className="bb-field__label">{label}</span>
        <div
          className={`bb-material-def__map-row${dropActive ? ' is-drop-target' : ''}`}
          onDragOver={(e) => onMapDragOver(e, field)}
          onDragLeave={(e) => onMapDragLeave(e, field)}
          onDrop={(e) => onMapDrop(e, field)}
        >
          <button
            type="button"
            className={`bb-material-def__map-thumb${selected ? '' : ' is-empty'}${dropActive ? ' is-drop-target' : ''}`}
            title={selected
              ? `${selected.name} — double-click to Edit Image; right-click for more; drop to replace`
              : 'Drop a texture from the Texture Library'}
            aria-label={selected
              ? `${label}: ${selected.name}. Double-click to edit image.`
              : `${label}: none`}
            onDoubleClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!selected) return;
              openMapTexture(selected);
            }}
            onContextMenu={(e) => openMapThumbMenu(e, {
              field, label, selected, selectedId,
            })}
          >
            {selected ? (
              <AssetThumbnail asset={selected} size={44} />
            ) : (
              <span className="bb-material-def__map-empty">None</span>
            )}
          </button>
          <AssetSelect
            disabled={disabled}
            value={selectedId}
            assets={textures}
            leading={[{ value: '', label: '(none)' }]}
            ariaLabel={label}
            onChange={(id) => patch({ [field]: id || null })}
          />
        </div>
      </div>
    );
  };

  const colorField = (label, field) => (
    <label className="bb-field" key={field}>
      <span className="bb-field__label">{label}</span>
      <input
        className="bb-input"
        type="color"
        disabled={disabled}
        value={normalizeHex(draft[field])}
        onChange={(e) => patch({ [field]: e.target.value })}
      />
    </label>
  );

  const scrub = (label, field, opts = {}) => (
    <MaterialScrub
      key={field}
      field={field}
      label={label}
      disabled={opts.disabled != null ? opts.disabled : disabled}
      value={opts.value ?? draft[field]}
      step={opts.step}
      min={opts.min}
      max={opts.max}
      sliderMin={opts.sliderMin}
      sliderMax={opts.sliderMax}
      numberMin={opts.numberMin}
      numberMax={opts.numberMax}
      onGestureBegin={onGestureBegin}
      onGestureCommit={onGestureCommit}
      onGestureCancel={onGestureCancel}
      onChange={(v) => {
        if (opts.map) patch(opts.map(v));
        else patch({ [field]: v });
      }}
      helpId={opts.helpId}
    />
  );

  const check = (label, field, opts = {}) => (
    <label className="bb-field bb-field--row" key={field}>
      <input
        type="checkbox"
        disabled={disabled}
        checked={opts.checked != null ? opts.checked : Boolean(draft[field])}
        onChange={(e) => {
          if (opts.map) patch(opts.map(e.target.checked));
          else patch({ [field]: e.target.checked });
        }}
      />
      <span className="bb-field__label">{label}</span>
    </label>
  );

  return (
    <FieldMemoryScope owner={`material:${draft.id}`}>
    <div className="bb-material-def">
      <CollapsibleGroup storagePrefixes={['materials.form.']}>
        <AiAuthoringPanel
          domainId="materials"
          storageKey="materials.form.aiAuthoring"
          disabled={disabled}
          contextSnapshot={draft}
          assetPicker={{
            label: 'Texture',
            assets: textures,
            value: aiTextureId,
            onChange: setAiTextureId,
            emptyLabel: 'None',
          }}
          buildMessages={({ prompt, refine, contextSnapshot, chosenAsset }) => buildMaterialAiMessages({
            prompt,
            refine,
            currentMaterial: contextSnapshot,
            textureIds: textures.map((t) => t.id).filter(Boolean),
            chosenAsset,
          })}
          parseAndValidate={(raw, ctx) => pinMaterialAiChosenTexture(
            parseAndValidateMaterialAi(raw, draft, { prompt: ctx?.prompt || '' }),
            draft,
            { prompt: ctx?.prompt, textureId: ctx?.chosenAsset?.id || '' },
          )}
          onApply={(normalized) => {
            if (!onChange) return;
            onChange(normalizeMaterialDefinition({
              ...normalized,
              id: draft.id,
            }));
          }}
        />
        <Collapsible title="Base" storageKey="materials.form.base" defaultOpen>
          <label className="bb-field" {...helpProps('materials.shadingModel')}>
            <span className="bb-field__label">Shading model</span>
            <select
              className="bb-select"
              disabled={disabled || isInstance}
              value={model}
              onChange={(e) => patch({ shadingModel: e.target.value })}
            >
              {MATERIAL_SHADING_MODELS.map((id) => (
                <option key={id} value={id}>{SHADING_LABELS[id] || id}</option>
              ))}
            </select>
          </label>
          <p className="bb-muted">
            Legacy assets default to Standard. Physical unlocks clearcoat, glass, sheen, and related maps.
          </p>
          <label className="bb-field">
            <span className="bb-field__label">Name</span>
            <input
              className="bb-input"
              disabled={disabled}
              value={draft.name || ''}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          {colorField('Base Color', 'baseColor')}
          {textureSelect('Base Color Map', 'baseColorMapId')}
          {(isPbr || isToon) && (
            <>
              {textureSelect('Normal Map', 'normalMapId')}
              {scrub('Normal Scale', 'normalScale', { step: 0.05, min: 0 })}
            </>
          )}
          {isMatcap && textureSelect('Matcap Map', 'matcapMapId', 'materials.matcap')}
          {isToon && textureSelect('Gradient Map', 'gradientMapId', 'materials.toon')}
          {isBasic && scrub('Reflectivity', 'reflectivity', { step: 0.05, min: 0, max: 1 })}
        </Collapsible>

        <Collapsible title="Sounds" storageKey="materials.form.sounds">
          {soundSelect('Footstep', 'footstepSoundId')}
          {soundSelect('Body hit', 'bodyHitSoundId')}
          {soundSelect('Object hit', 'objectHitSoundId')}
          {soundSelect('Wall', 'wallSoundId')}
        </Collapsible>

        <Collapsible title="Hit decal" storageKey="materials.form.hitDecal">
          <label className="bb-field" {...helpProps('materials.hitDecal.weapon')}>
            <span className="bb-field__label">Weapon</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={draft.hitDecalWeaponId || DEFAULT_HIT_DECAL_WEAPON_ID}
              aria-label="Weapon"
              onChange={(e) => patch({ hitDecalWeaponId: e.target.value })}
            >
              {WEAPON_HIT_DECAL_PREFAB_IDS.map((id) => (
                <option key={id} value={id}>{id === 'prefab_weapon' ? 'Weapon' : 'Pistol'}</option>
              ))}
            </select>
          </label>
          <label className="bb-field" {...helpProps('materials.hitDecal.material')}>
            <span className="bb-field__label">Hit decal</span>
            <AssetSelect
              disabled={disabled || draft.hitDecalVariation === 'cycle'}
              value={draft.hitDecalMaterialId === 'none' ? 'none' : (draft.hitDecalMaterialId || '')}
              assets={materials}
              leading={[
                { value: '', label: 'Default weapon hole' },
                { value: 'none', label: '(none)' },
              ]}
              ariaLabel="Hit decal"
              onChange={(id) => patch({ hitDecalMaterialId: id || null })}
            />
          </label>
          <label className="bb-field" {...helpProps('materials.hitDecal.variation')}>
            <span className="bb-field__label">Hit Decal Variation</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={draft.hitDecalVariation || 'fixed'}
              aria-label="Hit Decal Variation"
              onChange={(e) => patch({ hitDecalVariation: e.target.value })}
            >
              {HIT_DECAL_VARIATIONS.map((id) => (
                <option key={id} value={id}>{id === 'cycle' ? 'Cycle' : 'Fixed'}</option>
              ))}
            </select>
          </label>
          <label className="bb-field" {...helpProps('materials.hitDecal.rotation')}>
            <span className="bb-field__label">Hit Decal Rotation</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={draft.hitDecalRotation || 'none'}
              aria-label="Hit Decal Rotation"
              onChange={(e) => patch({ hitDecalRotation: e.target.value })}
            >
              {HIT_DECAL_ROTATIONS.map((id) => (
                <option key={id} value={id}>{id === 'step' ? 'Step' : 'None'}</option>
              ))}
            </select>
          </label>
        </Collapsible>

        <Collapsible title="Hit particle" storageKey="materials.form.hitParticle">
          <label className="bb-field" {...helpProps('materials.hitParticle.asset')}>
            <span className="bb-field__label">Hit particle</span>
            <AssetSelect
              disabled={disabled}
              value={draft.hitParticleAssetId === HIT_PARTICLE_NONE ? HIT_PARTICLE_NONE : (draft.hitParticleAssetId || '')}
              assets={particles}
              leading={[
                { value: '', label: 'Default hit particles' },
                { value: HIT_PARTICLE_NONE, label: '(none)' },
              ]}
              ariaLabel="Hit particle"
              onChange={(id) => patch({ hitParticleAssetId: id || null })}
            />
          </label>
        </Collapsible>

        {isPbr && (
          <Collapsible title="Reflection" storageKey="materials.form.reflection" defaultOpen>
            <p className="bb-muted">
              Environment / probe light plus screen-space reflections on glossy surfaces.
              Env Map Intensity 0 turns environment light off for this material. A mirror-like
              floor with live character reflections is a Planar Reflector actor (Selected Surface
              → Reflect this surface); it is not set on the material.
            </p>
            {scrub('Env Map Intensity', 'envMapIntensity', {
              step: 0.05,
              min: 0,
              disabled,
              helpId: 'materials.envMapIntensity',
            })}
            {scrub('Roughness', 'roughness', {
              step: 0.05,
              min: 0,
              max: 1,
              helpId: 'materials.reflection.roughness',
            })}
            {scrub('Metalness', 'metalness', {
              step: 0.05,
              min: 0,
              max: 1,
              helpId: 'materials.reflection.metalness',
            })}
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              onClick={() => resetGroup({
                reflective: true,
                envMapIntensity: 1,
                planarMix: 0.28,
                roughness: 0.75,
                metalness: 0.05,
              })}
              {...helpProps('materials.resetGroup')}
            >
              Reset reflection
            </button>
          </Collapsible>
        )}

        {isPbr && (
          <Collapsible title="Surface response" storageKey="materials.form.surface" defaultOpen>
            {textureSelect('Roughness Map', 'roughnessMapId')}
            {textureSelect('Metalness Map', 'metalnessMapId')}
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              onClick={() => resetGroup({
                roughnessMapId: null,
                metalnessMapId: null,
              })}
              {...helpProps('materials.resetGroup')}
            >
              Reset maps
            </button>
          </Collapsible>
        )}

        {(isPbr || isToon || isBasic) && (
          <Collapsible title="Maps" storageKey="materials.form.maps">
            {textureSelect('AO Map', 'aoMapId')}
            {scrub('AO Intensity', 'aoMapIntensity', {
              step: 0.05,
              min: 0,
              sliderMax: Math.max(2, Number(draft.aoMapIntensity) || 0),
              numberMax: null,
            })}
            {(isPbr || isToon) && (
              <>
                {textureSelect('Bump Map', 'bumpMapId')}
                {scrub('Bump Scale', 'bumpScale', {
                  step: 0.05,
                  sliderMin: Math.min(-2, Number(draft.bumpScale) || 0),
                  sliderMax: Math.max(2, Number(draft.bumpScale) || 0),
                  numberMin: null,
                  numberMax: null,
                })}
                {textureSelect('Displacement Map', 'displacementMapId')}
                {scrub('Displacement Scale', 'displacementScale', {
                  step: 0.05,
                  sliderMin: Math.min(-2, Number(draft.displacementScale) || 0),
                  sliderMax: Math.max(2, Number(draft.displacementScale) || 0),
                  numberMin: null,
                  numberMax: null,
                })}
                {scrub('Displacement Bias', 'displacementBias', {
                  step: 0.05,
                  sliderMin: Math.min(-1, Number(draft.displacementBias) || 0),
                  sliderMax: Math.max(1, Number(draft.displacementBias) || 0),
                  numberMin: null,
                  numberMax: null,
                })}
              </>
            )}
            {textureSelect('Alpha Map', 'alphaMapId')}
            {textureSelect('Light Map', 'lightMapId')}
            {scrub('Light Map Intensity', 'lightMapIntensity', {
              step: 0.05,
              min: 0,
              sliderMax: Math.max(2, Number(draft.lightMapIntensity) || 0),
              numberMax: null,
            })}
          </Collapsible>
        )}

        {(isPbr || isToon) && (
          <Collapsible title="Emissive" storageKey="materials.form.emissive">
            {colorField('Emissive', 'emissive')}
            {scrub('Emissive Intensity', 'emissiveIntensity', { step: 0.1, min: 0 })}
            {textureSelect('Emissive Map', 'emissiveMapId')}
          </Collapsible>
        )}

        {isPhysical && (
          <>
            <Collapsible title="Clearcoat" storageKey="materials.form.clearcoat">
              {scrub('Clearcoat', 'clearcoat', { step: 0.05, min: 0, max: 1 })}
              {scrub('Clearcoat Roughness', 'clearcoatRoughness', { step: 0.05, min: 0, max: 1 })}
              {textureSelect('Clearcoat Map', 'clearcoatMapId')}
              {textureSelect('Clearcoat Normal Map', 'clearcoatNormalMapId')}
              {scrub('Clearcoat Normal Scale', 'clearcoatNormalScale', { step: 0.05, min: 0 })}
              {textureSelect('Clearcoat Roughness Map', 'clearcoatRoughnessMapId')}
            </Collapsible>

            <Collapsible title="Transmission / glass" storageKey="materials.form.transmission">
              {scrub('Transmission', 'transmission', { step: 0.05, min: 0, max: 1 })}
              {textureSelect('Transmission Map', 'transmissionMapId')}
              {scrub('Thickness', 'thickness', { step: 0.05, min: 0 })}
              {textureSelect('Thickness Map', 'thicknessMapId')}
              {scrub('IOR', 'ior', { step: 0.01, min: 1, max: 2.333 })}
              {colorField('Attenuation Color', 'attenuationColor')}
              {scrub('Attenuation Distance', 'attenuationDistance', {
                step: 0.1,
                min: 0,
                value: Number.isFinite(draft.attenuationDistance) && draft.attenuationDistance !== Infinity
                  ? draft.attenuationDistance
                  : 0,
                map: (v) => ({ attenuationDistance: v <= 0 ? Infinity : v }),
              })}
              {scrub('Dispersion', 'dispersion', { step: 0.05, min: 0 })}
            </Collapsible>

            <Collapsible title="Sheen" storageKey="materials.form.sheen">
              {scrub('Sheen', 'sheen', { step: 0.05, min: 0, max: 1 })}
              {scrub('Sheen Roughness', 'sheenRoughness', { step: 0.05, min: 0, max: 1 })}
              {colorField('Sheen Color', 'sheenColor')}
              {textureSelect('Sheen Color Map', 'sheenColorMapId')}
              {textureSelect('Sheen Roughness Map', 'sheenRoughnessMapId')}
            </Collapsible>

            <Collapsible title="Specular" storageKey="materials.form.specular">
              {scrub('Specular Intensity', 'specularIntensity', { step: 0.05, min: 0 })}
              {colorField('Specular Color', 'specularColor')}
              {textureSelect('Specular Intensity Map', 'specularIntensityMapId')}
              {textureSelect('Specular Color Map', 'specularColorMapId')}
            </Collapsible>

            <Collapsible title="Iridescence" storageKey="materials.form.iridescence">
              {scrub('Iridescence', 'iridescence', { step: 0.05, min: 0, max: 1 })}
              {scrub('Iridescence IOR', 'iridescenceIOR', { step: 0.01, min: 1, max: 2.333 })}
              {scrub('Thickness Min (nm)', 'iridescenceThicknessMin', { step: 10, min: 0 })}
              {scrub('Thickness Max (nm)', 'iridescenceThicknessMax', { step: 10, min: 0 })}
              {textureSelect('Iridescence Map', 'iridescenceMapId')}
              {textureSelect('Iridescence Thickness Map', 'iridescenceThicknessMapId')}
            </Collapsible>

            <Collapsible title="Anisotropy" storageKey="materials.form.anisotropy">
              {scrub('Anisotropy', 'anisotropy', { step: 0.05, min: -1, max: 1 })}
              {scrub('Anisotropy Rotation°', 'anisotropyRotation', { step: 1 })}
              {textureSelect('Anisotropy Map', 'anisotropyMapId')}
            </Collapsible>
          </>
        )}

        <Collapsible title="Opacity & coverage" storageKey="materials.form.opacity" defaultOpen>
          {scrub('Opacity', 'opacity', {
            step: 0.05,
            min: 0,
            max: 1,
            map: (opacity) => ({ opacity, transparent: opacity < 1 || draft.transparent }),
          })}
          {check('Transparent', 'transparent')}
          {scrub('Alpha Test', 'alphaTest', { step: 0.01, min: 0, max: 1, helpId: 'materials.alphaTest' })}
          {check('Alpha Hash', 'alphaHash')}
          {check('Alpha To Coverage', 'alphaToCoverage')}
        </Collapsible>

        <Collapsible title="Surface flags" storageKey="materials.form.flags">
          <label className="bb-field">
            <span className="bb-field__label">Side</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={draft.side || 'front'}
              onChange={(e) => patch({ side: e.target.value })}
            >
              {MATERIAL_SIDES.map((s) => (
                <option key={s} value={s}>
                  {s === 'front' ? 'Front' : s === 'back' ? 'Back' : 'Double'}
                </option>
              ))}
            </select>
          </label>
          {check('Depth Write', 'depthWrite', { checked: draft.depthWrite !== false })}
          {check('Wireframe', 'wireframe')}
          {check('Flat Shading', 'flatShading')}
          {check('Fog', 'fog', { checked: draft.fog !== false })}
          {check('Tone Mapped', 'toneMapped', { checked: draft.toneMapped !== false })}
        </Collapsible>

        <Collapsible title="Material UV (Layer 2)" storageKey="materials.form.uv">
          <p className="bb-muted" {...helpProps('materials.uvLayers')}>
            Layer 2 scales/offsets/rotates all maps together. Texture Asset Viewer
            transform (repeat/offset/rotation) applies first; surface face UV is Layer 1.
          </p>
          <div className="bb-field-row">
            {scrub('Scale U', 'uvScale.x', {
              step: 0.05,
              value: draft.uvScale?.x ?? 1,
              map: (v) => ({ uvScale: { x: v, y: draft.uvScale?.y ?? 1 } }),
            })}
            {scrub('Scale V', 'uvScale.y', {
              step: 0.05,
              value: draft.uvScale?.y ?? 1,
              map: (v) => ({ uvScale: { x: draft.uvScale?.x ?? 1, y: v } }),
            })}
          </div>
          <div className="bb-field-row">
            {scrub('Offset U', 'uvOffset.x', {
              step: 0.05,
              value: draft.uvOffset?.x ?? 0,
              map: (v) => ({ uvOffset: { x: v, y: draft.uvOffset?.y ?? 0 } }),
            })}
            {scrub('Offset V', 'uvOffset.y', {
              step: 0.05,
              value: draft.uvOffset?.y ?? 0,
              map: (v) => ({ uvOffset: { x: draft.uvOffset?.x ?? 0, y: v } }),
            })}
          </div>
          {scrub('UV Rotation°', 'uvRotation', { step: 1 })}
        </Collapsible>

        <Collapsible title="UV Channels" storageKey="materials.form.mapChannels">
          <p className="bb-muted" {...helpProps('materials.uvChannels')}>
            Select which geometry UV set each assigned map samples (Three.js Texture.channel).
            Defaults are UV0. Set AO/lightMap to UV1/UV2 when geometry has those sets. Missing channels warn at bind time — baking is not included.
          </p>
          <div className="bb-map-channels">
            {Object.entries(MAP_ID_TO_CHANNEL_KEY)
              .filter(([mapIdField]) => draft[mapIdField])
              .map(([mapIdField, channelKey]) => {
                const channels = normalizeMapChannels(draft.mapChannels);
                const value = channels[channelKey] ?? DEFAULT_MAP_CHANNELS[channelKey] ?? 0;
                return (
                  <label className="bb-field" key={mapIdField}>
                    <span className="bb-field__label">{channelKey} UV</span>
                    <select
                      className="bb-select"
                      disabled={disabled}
                      value={String(value)}
                      onChange={(e) => {
                        const next = normalizeMapChannels({
                          ...draft.mapChannels,
                          [channelKey]: Number(e.target.value),
                        });
                        patch({ mapChannels: next });
                      }}
                    >
                      <option value="0">UV0</option>
                      <option value="1">UV1</option>
                      <option value="2">UV2</option>
                      <option value="3">UV3</option>
                    </select>
                  </label>
                );
              })}
            {!Object.keys(MAP_ID_TO_CHANNEL_KEY).some((f) => draft[f]) && (
              <p className="bb-muted">Assign a texture map above to choose its UV channel.</p>
            )}
          </div>
        </Collapsible>
      </CollapsibleGroup>
    </div>
    </FieldMemoryScope>
  );
}

function MaterialScrub({
  field,
  label,
  value,
  disabled,
  step = 0.05,
  min,
  max,
  sliderMin,
  sliderMax,
  numberMin,
  numberMax,
  onChange,
  onGestureBegin,
  onGestureCommit,
  onGestureCancel,
  helpId,
}) {
  const numeric = Number.isFinite(value) ? value : 0;
  const rangeMin = sliderMin ?? min;
  const rangeMax = sliderMax ?? max;
  const bounded = Number.isFinite(Number(rangeMin)) && Number.isFinite(Number(rangeMax));
  if (!bounded) {
    return (
      <label className="bb-field" {...(helpId ? helpProps(helpId) : {})}>
        <span className="bb-field__label">{label}</span>
        <ScrubNumberInput
          className="bb-input"
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          value={numeric}
          onGestureStart={onGestureBegin}
          onChange={onChange}
          onCommit={onGestureCommit}
          onCancel={onGestureCancel}
        />
      </label>
    );
  }
  return (
    <DraftSliderField
      label={label}
      helpId={helpId}
      fieldKey={`material.${field || label}`}
      value={numeric}
      disabled={disabled}
      step={step}
      min={rangeMin}
      max={rangeMax}
      numberMin={numberMin}
      numberMax={numberMax}
      onChange={onChange}
      onBegin={onGestureBegin}
      onCommit={onGestureCommit}
      onCancel={onGestureCancel}
    />
  );
}

function normalizeHex(color) {
  if (!color) return '#888888';
  if (color.startsWith('#') && color.length === 7) return color;
  return '#888888';
}
