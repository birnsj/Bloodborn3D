import {
  DEFAULT_WORLD_PLAY,
  PLAY_CONTROLLER_IDS,
  PLAY_CONTROLLER_LABELS,
} from '../../core/World.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

/**
 * Shared Play / Camera field set for World Settings and Characters.
 * Help ids stay on world.play.* (shared encyclopedia entries).
 */
export function PlayCameraFields({
  play,
  disabled = false,
  gridSize = 10,
  onChange,
}) {
  const value = play || DEFAULT_WORLD_PLAY;
  const fp = value.firstPerson || DEFAULT_WORLD_PLAY.firstPerson;
  const tp = value.thirdPerson || DEFAULT_WORLD_PLAY.thirdPerson;
  const iso = value.isometric || DEFAULT_WORLD_PLAY.isometric;
  const patch = (partial) => onChange?.(partial);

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
      <label className="bb-field" {...helpProps('world.play.moveSpeed')}>
        <span className="bb-field__label">Move speed</span>
        <ScrubNumberInput
          className="bb-input"
          min={50}
          max={2000}
          step={10}
          disabled={disabled}
          value={value.moveSpeed}
          onChange={(v) => patch({ moveSpeed: v })}
        />
      </label>
      <label className="bb-field" {...helpProps('world.play.lookSensitivity')}>
        <span className="bb-field__label">Look sensitivity</span>
        <ScrubNumberInput
          className="bb-input"
          min={0.25}
          max={4}
          step={0.05}
          disabled={disabled}
          value={value.lookSensitivity}
          onChange={(v) => patch({ lookSensitivity: v })}
        />
      </label>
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
          <label className="bb-field" {...helpProps('world.play.firstPerson.eyeHeight')}>
            <span className="bb-field__label">Eye height</span>
            <ScrubNumberInput
              className="bb-input"
              min={40}
              max={400}
              step={gridSize || 10}
              disabled={disabled}
              value={fp.eyeHeight}
              onChange={(v) => patch({ firstPerson: { eyeHeight: v } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.firstPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            <ScrubNumberInput
              className="bb-input"
              min={30}
              max={120}
              step={1}
              disabled={disabled}
              value={fp.fov}
              onChange={(v) => patch({ firstPerson: { fov: v } })}
            />
          </label>
        </>
      )}

      {value.controller === 'thirdPerson' && (
        <>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomLength')}>
            <span className="bb-field__label">Boom length</span>
            <ScrubNumberInput
              className="bb-input"
              min={50}
              max={2000}
              step={10}
              disabled={disabled}
              value={tp.boomLength}
              onChange={(v) => patch({ thirdPerson: { boomLength: v } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomHeight')}>
            <span className="bb-field__label">Boom height</span>
            <ScrubNumberInput
              className="bb-input"
              min={0}
              max={800}
              step={10}
              disabled={disabled}
              value={tp.boomHeight}
              onChange={(v) => patch({ thirdPerson: { boomHeight: v } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.shoulderOffset')}>
            <span className="bb-field__label">Shoulder offset</span>
            <ScrubNumberInput
              className="bb-input"
              min={-400}
              max={400}
              step={5}
              disabled={disabled}
              value={tp.shoulderOffset}
              onChange={(v) => patch({
                thirdPerson: { shoulderOffset: v },
              })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomLag')}>
            <span className="bb-field__label">Boom lag</span>
            <ScrubNumberInput
              className="bb-input"
              min={0}
              max={100}
              step={1}
              disabled={disabled}
              value={tp.boomLag}
              onChange={(v) => patch({ thirdPerson: { boomLag: v } })}
            />
          </label>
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
          <label className="bb-field" {...helpProps('world.play.thirdPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            <ScrubNumberInput
              className="bb-input"
              min={30}
              max={120}
              step={1}
              disabled={disabled}
              value={tp.fov}
              onChange={(v) => patch({ thirdPerson: { fov: v } })}
            />
          </label>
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
          <label className="bb-field" {...helpProps('world.play.isometric.distance')}>
            <span className="bb-field__label">Distance</span>
            <ScrubNumberInput
              className="bb-input"
              min={200}
              max={8000}
              step={50}
              disabled={disabled}
              value={iso.distance}
              onChange={(v) => patch({ isometric: { distance: v } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.isometric.pitch')}>
            <span className="bb-field__label">Pitch (deg)</span>
            <ScrubNumberInput
              className="bb-input"
              min={10}
              max={89}
              step={1}
              disabled={disabled}
              value={iso.pitchDegrees}
              onChange={(v) => patch({ isometric: { pitchDegrees: v } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.isometric.yaw')}>
            <span className="bb-field__label">Yaw (deg)</span>
            <ScrubNumberInput
              className="bb-input"
              min={-180}
              max={180}
              step={1}
              disabled={disabled}
              value={iso.yawDegrees}
              onChange={(v) => patch({ isometric: { yawDegrees: v } })}
            />
          </label>
          <label className="bb-field bb-field--row" {...helpProps('world.play.isometric.orthographic')}>
            <input
              type="checkbox"
              disabled={disabled}
              checked={iso.orthographic !== false}
              onChange={(e) => patch({ isometric: { orthographic: e.target.checked } })}
            />
            <span className="bb-field__label">Orthographic</span>
          </label>
          <label className="bb-field" {...helpProps('world.play.isometric.orthoSize')}>
            <span className="bb-field__label">Ortho size</span>
            <ScrubNumberInput
              className="bb-input"
              min={100}
              max={5000}
              step={50}
              disabled={disabled || iso.orthographic === false}
              value={iso.orthoSize}
              onChange={(v) => patch({ isometric: { orthoSize: v } })}
            />
          </label>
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
