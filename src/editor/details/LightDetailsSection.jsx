import { useMemo } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  LIGHT_TYPES,
  LENSFLARE_PRESETS,
  createLensflareFromPreset,
} from '../../components/LightComponent.js';
import { normalizeHex } from './detailsUtils.js';
import { LightScrubNumber, LightSliderNumber } from './scrubFields.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';

export function LightDetailsSection({
  light,
  disabled,
  world,
  updateSelectedLight,
}) {
  const { registry, getLensflareDefinition } = useAssetBrowser();
  const textures = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture),
    [registry],
  );
  const lensflareLibrary = useMemo(
    () => listByKind(registry, ASSET_KINDS.lensflare),
    [registry],
  );
  const actors = world?.actors || [];
  const type = light.lightType || 'point';
  const isPoint = type === 'point';
  const isSpot = type === 'spot';
  const isDir = type === 'directional';
  const isHemi = type === 'hemisphere';
  const isRect = type === 'rectArea';
  const isAmbient = type === 'ambient';
  const canShadow = isPoint || isSpot || isDir;
  const canDecay = isPoint || isSpot;
  const canTarget = isSpot || isDir;
  const shadowMapType = world?.renderer?.shadowMapType || 'PCF';
  const radiusApplies = shadowMapType === 'PCF' || shadowMapType === 'VSM';
  const blurApplies = shadowMapType === 'VSM';

  const typeLabel = {
    point: 'Point',
    spot: 'Spot',
    directional: 'Directional',
    ambient: 'Ambient',
    hemisphere: 'Hemisphere',
    rectArea: 'Rect Area',
  };

  return (
    <Collapsible title="Light" storageKey="details.light" defaultOpen>
      <div {...tutorialProps('details.light')}>
          <label className="bb-field" {...helpProps('details.light.type')}>
            <span className="bb-field__label">Type</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={type}
              onChange={(e) => updateSelectedLight({ lightType: e.target.value })}
            >
              {LIGHT_TYPES.map((id) => (
                <option key={id} value={id}>{typeLabel[id] || id}</option>
              ))}
            </select>
          </label>

          <Collapsible title="Base" storageKey="details.light.base" defaultOpen>
            <label className="bb-field">
              <span className="bb-field__label">{isHemi ? 'Sky Color' : 'Color'}</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={normalizeHex(light.color)}
                onChange={(e) => updateSelectedLight({ color: e.target.value })}
              />
            </label>
            {isHemi && (
              <label className="bb-field" {...helpProps('details.light.hemisphere')}>
                <span className="bb-field__label">Ground Color</span>
                <input
                  className="bb-input"
                  type="color"
                  disabled={disabled}
                  value={normalizeHex(light.groundColor)}
                  onChange={(e) => updateSelectedLight({ groundColor: e.target.value })}
                />
              </label>
            )}
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Intensity</span>
              <LightSliderNumber
                light={light}
                field="intensity"
                label="Edit light intensity"
                fieldKey="light.intensity"
                disabled={disabled}
                step={0.1}
                min={0}
                max={Math.max(10, Number(light.intensity) || 0)}
                numberMax={null}
                value={light.intensity}
              />
            </div>
            {!isAmbient && (
              <label className="bb-field bb-field--row" {...helpProps('details.light.lensflare')}>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(light.lensflareEnabled)}
                  onChange={(e) => updateSelectedLight({
                    lensflareEnabled: e.target.checked,
                    lensflareElements: e.target.checked && !(light.lensflareElements?.length)
                      ? createLensflareFromPreset(light.lensflarePreset || 'soft')
                      : light.lensflareElements,
                  })}
                />
                <span className="bb-field__label">Lensflare</span>
              </label>
            )}
            {canDecay && (
              <>
                <div className="bb-field bb-field--slider" {...helpProps('details.light.decay')}>
                  <span className="bb-field__label">Decay</span>
                  <LightSliderNumber
                    light={light}
                    field="decay"
                    label="Edit light decay"
                    fieldKey="light.decay"
                    disabled={disabled}
                    step={0.05}
                    min={0}
                    max={Math.max(4, Number(light.decay ?? 2) || 0)}
                    numberMax={null}
                    value={light.decay ?? 2}
                  />
                </div>
                <div className="bb-field bb-field--slider" {...helpProps('details.light.power')}>
                  <span className="bb-field__label">Power (lm)</span>
                  <LightSliderNumber
                    light={light}
                    field="power"
                    label="Edit light power"
                    fieldKey="light.power"
                    disabled={disabled}
                    step={10}
                    min={0}
                    max={Math.max(2000, Number(light.power != null
                      ? light.power
                      : (Number(light.intensity) || 0) * 4 * Math.PI) || 0)}
                    numberMax={null}
                    value={light.power != null
                      ? light.power
                      : (Number(light.intensity) || 0) * 4 * Math.PI}
                    map={(power) => ({
                      power,
                      intensity: power / (4 * Math.PI),
                    })}
                  />
                </div>
              </>
            )}
            {(isPoint || isSpot) && (
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Range (eu)</span>
                <LightSliderNumber
                  light={light}
                  field="range"
                  label="Edit light range"
                  fieldKey="light.range"
                  disabled={disabled}
                  step={25}
                  min={0}
                  max={Math.max(4000, Number(light.range) || 0)}
                  numberMax={null}
                  value={light.range}
                />
              </div>
            )}
            {isRect && (
              <>
                <label className="bb-field" {...helpProps('details.light.rectArea')}>
                  <span className="bb-field__label">Width (eu)</span>
                  <LightScrubNumber
                    light={light}
                    field="width"
                    label="Edit rect light width"
                    disabled={disabled}
                    step={10}
                    min={1}
                    value={light.width ?? 200}
                  />
                </label>
                <label className="bb-field">
                  <span className="bb-field__label">Height (eu)</span>
                  <LightScrubNumber
                    light={light}
                    field="height"
                    label="Edit rect light height"
                    disabled={disabled}
                    step={10}
                    min={1}
                    value={light.height ?? 200}
                  />
                </label>
                <p className="bb-muted">RectAreaLight has no shadows. Needs MeshStandard/Physical materials.</p>
              </>
            )}
          </Collapsible>

          {isSpot && (
            <Collapsible title="Spot" storageKey="details.light.spot" defaultOpen>
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Spot Angle°</span>
                <LightSliderNumber
                  light={light}
                  field="spotAngle"
                  label="Spot Angle"
                  fieldKey="light.spotAngle"
                  disabled={disabled}
                  step={1}
                  min={1}
                  max={90}
                  value={light.spotAngle}
                />
              </div>
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Penumbra</span>
                <LightSliderNumber
                  light={light}
                  field="spotPenumbra"
                  label="Penumbra"
                  fieldKey="light.spotPenumbra"
                  disabled={disabled}
                  step={0.05}
                  min={0}
                  max={1}
                  value={light.spotPenumbra}
                />
              </div>
              <label className="bb-field" {...helpProps('details.light.spotMap')}>
                <span className="bb-field__label">Projection Map</span>
                <AssetSelect
                  disabled={disabled}
                  value={light.spotMapId || ''}
                  assets={textures}
                  leading={[{ value: '', label: '(none)' }]}
                  onChange={(id) => updateSelectedLight({ spotMapId: id || null })}
                />
              </label>
            </Collapsible>
          )}

          {canTarget && (
            <Collapsible title="Target" storageKey="details.light.target">
              <label className="bb-field" {...helpProps('details.light.target')}>
                <span className="bb-field__label">Aim at Actor</span>
                <select
                  className="bb-select"
                  disabled={disabled}
                  value={light.targetActorId || ''}
                  onChange={(e) => updateSelectedLight({ targetActorId: e.target.value || null })}
                >
                  <option value="">(local −Y aim)</option>
                  {actors.map((a) => (
                    <option key={a.id} value={a.id}>{a.name || a.id}</option>
                  ))}
                </select>
              </label>
            </Collapsible>
          )}

          {canShadow && (
            <Collapsible title="Shadows" storageKey="details.light.shadows">
              <label className="bb-field bb-field--row">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(light.castShadow)}
                  onChange={(e) => updateSelectedLight({ castShadow: e.target.checked })}
                />
                <span className="bb-field__label">Cast Shadow</span>
              </label>
              <label className="bb-field">
                <span className="bb-field__label">Shadow Map</span>
                <select
                  className="bb-select"
                  disabled={disabled || !light.castShadow}
                  value={light.shadowMapSize || 1024}
                  onChange={(e) => updateSelectedLight({ shadowMapSize: Number(e.target.value) })}
                >
                  <option value={512}>512</option>
                  <option value={1024}>1024</option>
                  <option value={2048}>2048</option>
                </select>
              </label>
              <div className="bb-field bb-field--slider" {...helpProps('details.light.shadowBias')}>
                <span className="bb-field__label">Bias</span>
                <LightSliderNumber
                  light={light}
                  field="shadowBias"
                  label="Bias"
                  fieldKey="light.shadowBias"
                  disabled={disabled || !light.castShadow}
                  step={0.0001}
                  min={-0.01}
                  max={0.01}
                  value={light.shadowBias ?? -0.0005}
                />
              </div>
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Normal Bias</span>
                <LightSliderNumber
                  light={light}
                  field="shadowNormalBias"
                  label="Normal Bias"
                  fieldKey="light.shadowNormalBias"
                  disabled={disabled || !light.castShadow}
                  step={0.01}
                  min={0}
                  max={Math.max(1, Number(light.shadowNormalBias ?? 0.04) || 0)}
                  numberMax={null}
                  value={light.shadowNormalBias ?? 0.04}
                />
              </div>
              {radiusApplies && (
                <div className="bb-field bb-field--slider">
                  <span className="bb-field__label">Radius</span>
                  <LightSliderNumber
                    light={light}
                    field="shadowRadius"
                    label="Radius"
                    fieldKey="light.shadowRadius"
                    disabled={disabled || !light.castShadow}
                    step={0.1}
                    min={0}
                    max={Math.max(8, Number(light.shadowRadius ?? 2) || 0)}
                    numberMax={null}
                    value={light.shadowRadius ?? 2}
                  />
                </div>
              )}
              {blurApplies && (
                <div className="bb-field bb-field--slider">
                  <span className="bb-field__label">Blur Samples</span>
                  <LightSliderNumber
                    light={light}
                    field="shadowBlurSamples"
                    label="Blur Samples"
                    fieldKey="light.shadowBlurSamples"
                    disabled={disabled || !light.castShadow}
                    step={1}
                    min={1}
                    max={Math.max(16, Number(light.shadowBlurSamples ?? 8) || 1)}
                    numberMax={null}
                    value={light.shadowBlurSamples ?? 8}
                  />
                </div>
              )}
              {!radiusApplies && (
                <p className="bb-muted">Radius / blur apply to PCF and VSM shadow maps (World → Renderer).</p>
              )}
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Camera Near</span>
                <LightSliderNumber
                  light={light}
                  field="shadowCameraNear"
                  label="Camera Near"
                  fieldKey="light.shadowCameraNear"
                  disabled={disabled || !light.castShadow}
                  step={0.05}
                  min={0.01}
                  max={Math.max(5, Number(light.shadowCameraNear ?? (isDir ? 0.5 : 0.2)) || 0.01)}
                  numberMax={null}
                  value={light.shadowCameraNear ?? (isDir ? 0.5 : 0.2)}
                />
              </div>
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Camera Far</span>
                <LightSliderNumber
                  light={light}
                  field="shadowCameraFar"
                  label="Camera Far"
                  fieldKey="light.shadowCameraFar"
                  disabled={disabled || !light.castShadow}
                  step={1}
                  min={0.1}
                  max={Math.max(200, Number(light.shadowCameraFar ?? 80) || 0.1)}
                  numberMax={null}
                  value={light.shadowCameraFar ?? 80}
                />
              </div>
              {isDir && (
                <div className="bb-field bb-field--slider">
                  <span className="bb-field__label">Ortho Size (m)</span>
                  <LightSliderNumber
                    light={light}
                    field="shadowCameraSize"
                    label="Ortho Size"
                    fieldKey="light.shadowCameraSize"
                    disabled={disabled || !light.castShadow}
                    step={0.5}
                    min={0.5}
                    max={Math.max(80, Number(light.shadowCameraSize ?? 20) || 0.5)}
                    numberMax={null}
                    value={light.shadowCameraSize ?? 20}
                  />
                </div>
              )}
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={disabled}
                onClick={() => updateSelectedLight({
                  shadowBias: -0.0005,
                  shadowNormalBias: 0.04,
                  shadowRadius: 2,
                  shadowBlurSamples: 8,
                  shadowCameraNear: isDir ? 0.5 : 0.2,
                  shadowCameraFar: 80,
                  shadowCameraSize: 20,
                })}
                {...helpProps('details.light.shadowReset')}
              >
                Reset shadow defaults
              </button>
            </Collapsible>
          )}

          {!isAmbient && (
            <Collapsible title="Lensflare" storageKey="details.light.lensflare" defaultOpen>
              <label className="bb-field" {...helpProps('details.light.lensflarePreset')}>
                <span className="bb-field__label">Built-in preset</span>
                <select
                  className="bb-select"
                  disabled={disabled || !light.lensflareEnabled}
                  value={light.lensflarePreset || 'soft'}
                  onChange={(e) => {
                    const preset = e.target.value;
                    updateSelectedLight({
                      lensflarePreset: preset,
                      lensflareAssetId: null,
                      lensflareElements: preset === 'none'
                        ? []
                        : createLensflareFromPreset(preset),
                    });
                  }}
                >
                  {Object.keys(LENSFLARE_PRESETS).map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
              </label>
              <label className="bb-field" {...helpProps('details.light.lensflareLibrary')}>
                <span className="bb-field__label">Load preset…</span>
                <AssetSelect
                  disabled={disabled || !light.lensflareEnabled}
                  value={light.lensflareAssetId || ''}
                  assets={lensflareLibrary}
                  leading={[{ value: '', label: '— Library —' }]}
                  onChange={(id) => {
                    if (!id) {
                      updateSelectedLight({ lensflareAssetId: null });
                      return;
                    }
                    void getLensflareDefinition?.(id).then((def) => {
                      if (!def?.elements?.length) return;
                      updateSelectedLight({
                        lensflareEnabled: true,
                        lensflareAssetId: id,
                        lensflareElements: def.elements,
                        lensflareSpread: def.spread ?? 1,
                      });
                    });
                  }}
                />
              </label>
              <div className="bb-field bb-field--slider" {...helpProps('details.light.lensflareSpread')}>
                <span className="bb-field__label">Spread</span>
                <LightSliderNumber
                  light={light}
                  field="lensflareSpread"
                  label="Edit lensflare spread"
                  fieldKey="light.lensflareSpread"
                  disabled={disabled || !light.lensflareEnabled}
                  step={0.05}
                  min={0}
                  max={3}
                  value={light.lensflareSpread ?? 1}
                />
              </div>
              <p className="bb-muted">
                {(light.lensflareElements || []).length} element(s). Hidden in orthographic panes.
                Edit stacks in the Lensflare Editor.
              </p>
            </Collapsible>
          )}

          <Collapsible title="Helper" storageKey="details.light.helper">
            <label className="bb-field bb-field--row" {...helpProps('details.light.helper')}>
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(light.showHelper)}
                onChange={(e) => updateSelectedLight({ showHelper: e.target.checked })}
              />
              <span className="bb-field__label">Show native light helper</span>
            </label>
          </Collapsible>
      </div>
    </Collapsible>
  );
}
