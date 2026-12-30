import {
  DEFAULT_WORLD_PLAY,
  PLAY_CONTROLLER_IDS,
  PLAY_CONTROLLER_LABELS,
} from '../../core/World.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { SettingSliderNumber } from '../details/worldSettingSlider.jsx';
import { useSnapshotGesture } from '../details/useSnapshotGesture.js';
import { FirstPersonMotionFields } from './FirstPersonMotionFields.jsx';

function PlayNumber({
  sliders,
  fieldKey,
  label,
  value,
  min,
  max,
  step,
  limitMin,
  limitMax,
  disabled,
  play,
  onLive,
  onPreview,
  onCommitGesture,
  onChange,
}) {
  // `onLive` builds a play patch from a value; `onChange` takes the value itself.
  const gesture = useSnapshotGesture({
    snapshot: () => ({ play: structuredClone(play), value }),
    commit: (before) => onCommitGesture?.(before.play, `Edit ${label}`),
    restore: (before) => {
      if (onPreview) onPreview(before.play, { replace: true });
      else onChange?.(before.value);
    },
  });
  if (!sliders) {
    return (
      <ScrubNumberInput
        className="bb-input"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={onChange}
      />
    );
  }
  return (
    <SettingSliderNumber
      fieldKey={fieldKey}
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      limitMin={limitMin}
      limitMax={limitMax}
      disabled={disabled}
      onBegin={gesture.begin}
      onLive={(next) => {
        if (onPreview) onPreview(onLive(next));
        else onChange?.(next);
      }}
      onCommit={gesture.commit}
      onCancel={gesture.cancel}
      onUndo={onChange}
    />
  );
}

/**
 * Shared Play / Camera field set for World Settings and Characters.
 * Help ids stay on world.play.* (shared encyclopedia entries).
 * World Settings and Characters both pass sliders.
 */
export function PlayCameraFields({
  play,
  disabled = false,
  gridSize = 10,
  sliders = false,
  onChange,
  onPreview,
  onCommitGesture,
}) {
  const value = play || DEFAULT_WORLD_PLAY;
  const fp = value.firstPerson || DEFAULT_WORLD_PLAY.firstPerson;
  const tp = value.thirdPerson || DEFAULT_WORLD_PLAY.thirdPerson;
  const iso = value.isometric || DEFAULT_WORLD_PLAY.isometric;
  const patch = (partial) => onChange?.(partial);
  const number = (props) => (
    <PlayNumber
      sliders={sliders}
      disabled={disabled}
      play={value}
      onPreview={onPreview}
      onCommitGesture={onCommitGesture}
      {...props}
    />
  );
  const rowClass = sliders ? 'bb-field bb-field--slider' : 'bb-field';
  const Row = sliders ? 'div' : 'label';

  return (
    <>
      <label className="bb-field" {...helpProps('world.play.controller')}>
        <span className="bb-field__label">Player controller</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={value.controller}
          // Picking a mode directly detaches any custom controller asset bound to the level.
          onChange={(e) => patch({ controller: e.target.value, controllerAssetId: '' })}
        >
          {PLAY_CONTROLLER_IDS.map((id) => (
            <option key={id} value={id}>{PLAY_CONTROLLER_LABELS[id] || id}</option>
          ))}
        </select>
      </label>
      <Row className={rowClass} {...helpProps('world.play.moveSpeed')}>
        <span className="bb-field__label">Move speed</span>
        {number({
          fieldKey: 'play.moveSpeed',
          label: 'Move speed',
          min: 50,
          max: 2000,
          step: 10,
          value: value.moveSpeed,
          onLive: (v) => ({ moveSpeed: v }),
          onChange: (v) => patch({ moveSpeed: v }),
        })}
      </Row>
      <Row className={rowClass} {...helpProps('world.play.lookSensitivity')}>
        <span className="bb-field__label">Look sensitivity</span>
        {number({
          fieldKey: 'play.lookSensitivity',
          label: 'Look sensitivity',
          min: 0.25,
          max: 4,
          step: 0.05,
          value: value.lookSensitivity,
          onLive: (v) => ({ lookSensitivity: v }),
          onChange: (v) => patch({ lookSensitivity: v }),
        })}
      </Row>
      <label className="bb-field bb-field--row" {...helpProps('world.play.invertY')}>
        <input
          type="checkbox"
          disabled={disabled}
          checked={Boolean(value.invertY)}
          onChange={(e) => patch({ invertY: e.target.checked })}
        />
        <span className="bb-field__label">Invert Y</span>
      </label>

      {value.controller === 'firstPerson' && (
        <>
          <Row className={rowClass} {...helpProps('world.play.firstPerson.eyeHeight')}>
            <span className="bb-field__label">Eye height</span>
            {number({
              fieldKey: 'play.eyeHeight',
              label: 'Eye height',
              min: 40,
              max: 400,
              step: gridSize || 10,
              value: fp.eyeHeight,
              onLive: (v) => ({ firstPerson: { eyeHeight: v } }),
              onChange: (v) => patch({ firstPerson: { eyeHeight: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.firstPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            {number({
              fieldKey: 'play.firstPerson.fov',
              label: 'FOV',
              min: 30,
              max: 120,
              step: 1,
              value: fp.fov,
              onLive: (v) => ({ firstPerson: { fov: v } }),
              onChange: (v) => patch({ firstPerson: { fov: v } }),
            })}
          </Row>
          <FirstPersonMotionFields
            motion={fp.motion}
            disabled={disabled}
            rowClass={rowClass}
            Row={Row}
            number={number}
            onPatch={(motion) => patch({ firstPerson: { motion } })}
          />
        </>
      )}

      {value.controller === 'thirdPerson' && (
        <>
          <Row className={rowClass} {...helpProps('world.play.thirdPerson.boomLength')}>
            <span className="bb-field__label">Boom length</span>
            {number({
              fieldKey: 'play.boomLength',
              label: 'Boom length',
              min: 50,
              max: 2000,
              step: 10,
              value: tp.boomLength,
              onLive: (v) => ({ thirdPerson: { boomLength: v } }),
              onChange: (v) => patch({ thirdPerson: { boomLength: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.thirdPerson.boomHeight')}>
            <span className="bb-field__label">Boom height</span>
            {number({
              fieldKey: 'play.boomHeight',
              label: 'Boom height',
              min: 0,
              max: 800,
              step: 10,
              value: tp.boomHeight,
              onLive: (v) => ({ thirdPerson: { boomHeight: v } }),
              onChange: (v) => patch({ thirdPerson: { boomHeight: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.thirdPerson.shoulderOffset')}>
            <span className="bb-field__label">Shoulder offset</span>
            {number({
              fieldKey: 'play.shoulderOffset',
              label: 'Shoulder offset',
              min: -400,
              max: 400,
              step: 5,
              value: tp.shoulderOffset,
              onLive: (v) => ({ thirdPerson: { shoulderOffset: v } }),
              onChange: (v) => patch({ thirdPerson: { shoulderOffset: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.thirdPerson.boomLag')}>
            <span className="bb-field__label">Boom lag</span>
            {number({
              fieldKey: 'play.boomLag',
              label: 'Boom lag',
              min: 0,
              max: 100,
              step: 1,
              value: tp.boomLag,
              onLive: (v) => ({ thirdPerson: { boomLag: v } }),
              onChange: (v) => patch({ thirdPerson: { boomLag: v } }),
            })}
          </Row>
          {sliders ? (
            <>
              <Row className={rowClass} {...helpProps('world.play.thirdPerson.pitch')}>
                <span className="bb-field__label">Pitch min</span>
                {number({
                  fieldKey: 'play.pitchMin',
                  label: 'Pitch min',
                  min: -89,
                  max: 89,
                  step: 1,
                  value: tp.pitchMin,
                  limitMax: tp.pitchMax,
                  onLive: (v) => ({ thirdPerson: { pitchMin: v } }),
                  onChange: (v) => patch({ thirdPerson: { pitchMin: v } }),
                })}
              </Row>
              <Row className={rowClass} {...helpProps('world.play.thirdPerson.pitch')}>
                <span className="bb-field__label">Pitch max</span>
                {number({
                  fieldKey: 'play.pitchMax',
                  label: 'Pitch max',
                  min: -89,
                  max: 89,
                  step: 1,
                  value: tp.pitchMax,
                  limitMin: tp.pitchMin,
                  onLive: (v) => ({ thirdPerson: { pitchMax: v } }),
                  onChange: (v) => patch({ thirdPerson: { pitchMax: v } }),
                })}
              </Row>
            </>
          ) : (
            <label className="bb-field" {...helpProps('world.play.thirdPerson.pitch')}>
              <span className="bb-field__label">Pitch min / max</span>
              <div className="bb-axis-row">
                <ScrubNumberInput
                  className="bb-input"
                  min={-89}
                  max={89}
                  step={1}
                  disabled={disabled}
                  value={tp.pitchMin}
                  onChange={(v) => patch({ thirdPerson: { pitchMin: v } })}
                />
                <ScrubNumberInput
                  className="bb-input"
                  min={-89}
                  max={89}
                  step={1}
                  disabled={disabled}
                  value={tp.pitchMax}
                  onChange={(v) => patch({ thirdPerson: { pitchMax: v } })}
                />
              </div>
            </label>
          )}
          <Row className={rowClass} {...helpProps('world.play.thirdPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            {number({
              fieldKey: 'play.thirdPerson.fov',
              label: 'FOV',
              min: 30,
              max: 120,
              step: 1,
              value: tp.fov,
              onLive: (v) => ({ thirdPerson: { fov: v } }),
              onChange: (v) => patch({ thirdPerson: { fov: v } }),
            })}
          </Row>
          <label className="bb-field bb-field--row" {...helpProps('world.play.thirdPerson.collision')}>
            <input
              type="checkbox"
              disabled={disabled}
              checked={tp.collision !== false}
              onChange={(e) => patch({ thirdPerson: { collision: e.target.checked } })}
            />
            <span className="bb-field__label">Boom collision</span>
          </label>
        </>
      )}

      {value.controller === 'isometric' && (
        <>
          <Row className={rowClass} {...helpProps('world.play.isometric.distance')}>
            <span className="bb-field__label">Distance</span>
            {number({
              fieldKey: 'play.distance',
              label: 'Distance',
              min: 200,
              max: 8000,
              step: 50,
              value: iso.distance,
              onLive: (v) => ({ isometric: { distance: v } }),
              onChange: (v) => patch({ isometric: { distance: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.isometric.pitch')}>
            <span className="bb-field__label">Pitch (deg)</span>
            {number({
              fieldKey: 'play.isoPitch',
              label: 'Pitch',
              min: 10,
              max: 89,
              step: 1,
              value: iso.pitchDegrees,
              onLive: (v) => ({ isometric: { pitchDegrees: v } }),
              onChange: (v) => patch({ isometric: { pitchDegrees: v } }),
            })}
          </Row>
          <Row className={rowClass} {...helpProps('world.play.isometric.yaw')}>
            <span className="bb-field__label">Yaw (deg)</span>
            {number({
              fieldKey: 'play.isoYaw',
              label: 'Yaw',
              min: -180,
              max: 180,
              step: 1,
              value: iso.yawDegrees,
              onLive: (v) => ({ isometric: { yawDegrees: v } }),
              onChange: (v) => patch({ isometric: { yawDegrees: v } }),
            })}
          </Row>
          <label className="bb-field bb-field--row" {...helpProps('world.play.isometric.orthographic')}>
            <input
              type="checkbox"
              disabled={disabled}
              checked={iso.orthographic !== false}
              onChange={(e) => patch({ isometric: { orthographic: e.target.checked } })}
            />
            <span className="bb-field__label">Orthographic</span>
          </label>
          <Row className={rowClass} {...helpProps('world.play.isometric.orthoSize')}>
            <span className="bb-field__label">Ortho size</span>
            {number({
              fieldKey: 'play.orthoSize',
              label: 'Ortho size',
              min: 100,
              max: 5000,
              step: 50,
              value: iso.orthoSize,
              disabled: disabled || iso.orthographic === false,
              onLive: (v) => ({ isometric: { orthoSize: v } }),
              onChange: (v) => patch({ isometric: { orthoSize: v } }),
            })}
          </Row>
          <label className="bb-field bb-field--row" {...helpProps('world.play.isometric.yawOrbit')}>
            <input
              type="checkbox"
              disabled={disabled}
              checked={iso.yawOrbit !== false}
              onChange={(e) => patch({ isometric: { yawOrbit: e.target.checked } })}
            />
            <span className="bb-field__label">Yaw orbit (mouse)</span>
          </label>
        </>
      )}
    </>
  );
}
