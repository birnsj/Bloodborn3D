import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { IconCancel, IconSave } from '../../ui/icons.jsx';
import { SettingSliderNumber } from '../details/worldSettingSlider.jsx';
import {
  DEFAULT_AO_PARAMS,
  DEFAULT_NORMAL_PARAMS,
  DEFAULT_ROUGHNESS_PARAMS,
} from './pbrGeneratorState.js';

function SliderRow({
  fieldKey,
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}) {
  return (
    <div className="bb-field bb-field--slider">
      <span className="bb-field__label">{label}</span>
      <SettingSliderNumber
        fieldKey={fieldKey}
        label={label}
        value={value}
        disabled={disabled}
        step={step}
        min={min}
        max={max}
        onLive={onChange}
        onUndo={onChange}
      />
    </div>
  );
}

function CheckRow({ label, checked, disabled, onChange, helpId }) {
  return (
    <label className="bb-field bb-field--row" {...(helpId ? helpProps(helpId) : {})}>
      <input
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="bb-field__label">{label}</span>
    </label>
  );
}

/**
 * Right-hand PBR generator form: icon actions, then the same Collapsible
 * categories and slider rows as the Material Editor.
 */
export function PbrGeneratorControls({
  materialName,
  session,
  error,
  genMs,
  sourceSize,
  busy,
  applying,
  mapsReady,
  showAfter,
  tilePreview,
  onShowAfter,
  onTilePreview,
  onPatchTiling,
  onPatchNormal,
  onPatchRoughness,
  onPatchAo,
  onClose,
  onApply,
  children,
}) {
  const disabled = busy || applying;
  return (
    <>
      <div className="bb-material-editor__sidebar-toolbar">
        <div className="bb-material-editor__name">
          Generate PBR Maps
          {materialName ? ` · ${materialName}` : ''}
        </div>
        <p className="bb-muted">
          Local normal and roughness from the base-color texture. Cancel leaves the saved material unchanged.
        </p>
        <div className="bb-material-editor__actions" role="toolbar" aria-label="PBR generator actions">
          <div className="bb-material-editor__action-group" role="group" aria-label="PBR draft">
            <button
              type="button"
              className="bb-btn bb-btn--icon"
              disabled={applying}
              title="Cancel"
              aria-label="Cancel"
              onClick={onClose}
            >
              <IconCancel />
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--icon bb-btn--primary bb-btn--material-lg"
              disabled={applying || busy || !mapsReady}
              title={applying ? 'Applying…' : 'Apply & Save'}
              aria-label="Apply & Save"
              onClick={() => { void onApply?.(); }}
              {...helpProps('materials.pbrApply')}
            >
              <IconSave width={20} height={20} />
            </button>
          </div>
        </div>
        {error && <p className="bb-pbr-generator__error">{error}</p>}
      </div>
      <div className="bb-material-editor__sidebar-body" {...tutorialProps('materials.pbrParams')}>
        <CollapsibleGroup storagePrefixes={['materials.pbr.']}>
          <Collapsible title="Tiling" storageKey="materials.pbr.tiling" helpId="materials.pbrTiling" defaultOpen>
            <CheckRow
              label="Tile Horizontal (wrap)"
              checked={session.tiling.tileHorizontal}
              disabled={disabled}
              onChange={(tileHorizontal) => onPatchTiling({ tileHorizontal })}
            />
            <CheckRow
              label="Tile Vertical (wrap)"
              checked={session.tiling.tileVertical}
              disabled={disabled}
              onChange={(tileVertical) => onPatchTiling({ tileVertical })}
            />
          </Collapsible>

          <Collapsible title="Normal" storageKey="materials.pbr.normal" helpId="materials.pbrParams" defaultOpen>
            <SliderRow
              fieldKey="pbr.normal.strength"
              label="Surface detail strength"
              value={session.normal.strength}
              min={0}
              max={6}
              step={0.05}
              disabled={disabled}
              onChange={(strength) => onPatchNormal({ strength })}
            />
            <SliderRow
              fieldKey="pbr.normal.fineDetail"
              label="Fine detail"
              value={session.normal.fineDetail}
              min={0}
              max={1}
              step={0.05}
              disabled={disabled}
              onChange={(fineDetail) => onPatchNormal({ fineDetail })}
            />
            <SliderRow
              fieldKey="pbr.normal.largeScale"
              label="Large-scale relief"
              value={session.normal.largeScale}
              min={0}
              max={1}
              step={0.05}
              disabled={disabled}
              onChange={(largeScale) => onPatchNormal({ largeScale })}
            />
            <SliderRow
              fieldKey="pbr.normal.smoothing"
              label="Smoothing"
              value={session.normal.smoothing}
              min={0}
              max={1}
              step={0.05}
              disabled={disabled}
              onChange={(smoothing) => onPatchNormal({ smoothing })}
            />
            <CheckRow
              label="Invert height (dark = high)"
              checked={session.normal.invertHeight}
              disabled={disabled}
              onChange={(invertHeight) => onPatchNormal({ invertHeight })}
            />
            <CheckRow
              label="Invert Normal Y (DirectX)"
              checked={session.normal.invertY}
              disabled={disabled}
              onChange={(invertY) => onPatchNormal({ invertY })}
            />
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              onClick={() => onPatchNormal({ ...DEFAULT_NORMAL_PARAMS })}
              {...helpProps('materials.resetGroup')}
            >
              Reset normal
            </button>
          </Collapsible>

          <Collapsible title="Roughness" storageKey="materials.pbr.roughness" helpId="materials.pbrParams" defaultOpen>
            <label className="bb-field">
              <span className="bb-field__label">Mode</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={session.roughness.mode}
                onChange={(e) => onPatchRoughness({ mode: e.target.value })}
              >
                <option value="derived">From base color</option>
                <option value="uniform">Uniform</option>
              </select>
            </label>
            {session.roughness.mode === 'uniform' ? (
              <SliderRow
                fieldKey="pbr.roughness.uniformValue"
                label="Uniform roughness"
                value={session.roughness.uniformValue}
                min={0}
                max={1}
                step={0.01}
                disabled={disabled}
                onChange={(uniformValue) => onPatchRoughness({ uniformValue })}
              />
            ) : (
              <>
                <SliderRow
                  fieldKey="pbr.roughness.overall"
                  label="Overall roughness"
                  value={session.roughness.overall}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={disabled}
                  onChange={(overall) => onPatchRoughness({ overall })}
                />
                <SliderRow
                  fieldKey="pbr.roughness.contrast"
                  label="Contrast"
                  value={session.roughness.contrast}
                  min={0.1}
                  max={4}
                  step={0.05}
                  disabled={disabled}
                  onChange={(contrast) => onPatchRoughness({ contrast })}
                />
                <SliderRow
                  fieldKey="pbr.roughness.detail"
                  label="Detail intensity"
                  value={session.roughness.detail}
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={disabled}
                  onChange={(detail) => onPatchRoughness({ detail })}
                />
                <CheckRow
                  label="Invert"
                  checked={session.roughness.invert}
                  disabled={disabled}
                  onChange={(invert) => onPatchRoughness({ invert })}
                />
                <SliderRow
                  fieldKey="pbr.roughness.min"
                  label="Min roughness"
                  value={session.roughness.min}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={disabled}
                  onChange={(min) => onPatchRoughness({ min })}
                />
                <SliderRow
                  fieldKey="pbr.roughness.max"
                  label="Max roughness"
                  value={session.roughness.max}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={disabled}
                  onChange={(max) => onPatchRoughness({ max })}
                />
              </>
            )}
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              onClick={() => onPatchRoughness({ ...DEFAULT_ROUGHNESS_PARAMS })}
              {...helpProps('materials.resetGroup')}
            >
              Reset roughness
            </button>
          </Collapsible>

          <Collapsible title="Height & AO" storageKey="materials.pbr.ao" defaultOpen>
            <p className="bb-muted">
              Height is written to the Bump Map on Apply (Bump Scale is on the material).
              AO is an approximate crevice darkening, not baked from geometry.
            </p>
            <CheckRow
              label="Write AO map on Apply"
              checked={session.ao.enabled}
              disabled={disabled}
              onChange={(enabled) => onPatchAo({ enabled })}
            />
            <SliderRow
              fieldKey="pbr.ao.strength"
              label="AO strength"
              value={session.ao.strength}
              min={0}
              max={1}
              step={0.05}
              disabled={disabled}
              onChange={(strength) => onPatchAo({ strength })}
            />
            <SliderRow
              fieldKey="pbr.ao.radius"
              label="AO radius"
              value={session.ao.radius}
              min={0.05}
              max={1}
              step={0.05}
              disabled={disabled}
              onChange={(radius) => onPatchAo({ radius })}
            />
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              onClick={() => onPatchAo({ ...DEFAULT_AO_PARAMS })}
              {...helpProps('materials.resetGroup')}
            >
              Reset Height &amp; AO
            </button>
          </Collapsible>

          <Collapsible title="Preview" storageKey="materials.pbr.preview" helpId="materials.pbrPreview">
            <CheckRow
              label="After (with maps)"
              checked={showAfter}
              disabled={applying}
              onChange={onShowAfter}
            />
            <CheckRow
              label="Tile preview"
              checked={tilePreview}
              disabled={applying}
              onChange={onTilePreview}
            />
          </Collapsible>

          {children}
        </CollapsibleGroup>
        {genMs != null && (
          <p className="bb-muted">
            Last generate:
            {' '}
            {Math.round(genMs)}
            {' '}
            ms ·
            {' '}
            {sourceSize || '—'}
          </p>
        )}
      </div>
    </>
  );
}
