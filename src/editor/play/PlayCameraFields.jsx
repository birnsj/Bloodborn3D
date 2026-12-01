import {
  DEFAULT_WORLD_PLAY,
  PLAY_CONTROLLER_IDS,
  PLAY_CONTROLLER_LABELS,
} from '../../core/World.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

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
        <input
          className="bb-input"
          type="number"
          min={50}
          max={2000}
          step={10}
          disabled={disabled}
          value={value.moveSpeed}
          onChange={(e) => patch({ moveSpeed: Number(e.target.value) })}
        />
      </label>
      <label className="bb-field" {...helpProps('world.play.lookSensitivity')}>
        <span className="bb-field__label">Look sensitivity</span>
        <input
          className="bb-input"
          type="number"
          min={0.25}
          max={4}
          step={0.05}
          disabled={disabled}
          value={value.lookSensitivity}
          onChange={(e) => patch({ lookSensitivity: Number(e.target.value) })}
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
            <input
              className="bb-input"
              type="number"
              min={40}
              max={400}
              step={gridSize || 10}
              disabled={disabled}
              value={fp.eyeHeight}
              onChange={(e) => patch({ firstPerson: { eyeHeight: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.firstPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            <input
              className="bb-input"
              type="number"
              min={30}
              max={120}
              step={1}
              disabled={disabled}
              value={fp.fov}
              onChange={(e) => patch({ firstPerson: { fov: Number(e.target.value) } })}
            />
          </label>
        </>
      )}

      {value.controller === 'thirdPerson' && (
        <>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomLength')}>
            <span className="bb-field__label">Boom length</span>
            <input
              className="bb-input"
              type="number"
              min={50}
              max={2000}
              step={10}
              disabled={disabled}
              value={tp.boomLength}
              onChange={(e) => patch({ thirdPerson: { boomLength: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomHeight')}>
            <span className="bb-field__label">Boom height</span>
            <input
              className="bb-input"
              type="number"
              min={0}
              max={800}
              step={10}
              disabled={disabled}
              value={tp.boomHeight}
              onChange={(e) => patch({ thirdPerson: { boomHeight: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.shoulderOffset')}>
            <span className="bb-field__label">Shoulder offset</span>
            <input
              className="bb-input"
              type="number"
              min={-400}
              max={400}
              step={5}
              disabled={disabled}
              value={tp.shoulderOffset}
              onChange={(e) => patch({
                thirdPerson: { shoulderOffset: Number(e.target.value) },
              })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.boomLag')}>
            <span className="bb-field__label">Boom lag</span>
            <input
              className="bb-input"
              type="number"
              min={0}
              max={100}
              step={1}
              disabled={disabled}
              value={tp.boomLag}
              onChange={(e) => patch({ thirdPerson: { boomLag: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.pitch')}>
            <span className="bb-field__label">Pitch min / max</span>
            <div className="bb-axis-row">
              <input
                className="bb-input"
                type="number"
                min={-89}
                max={89}
                step={1}
                disabled={disabled}
                value={tp.pitchMin}
                onChange={(e) => patch({ thirdPerson: { pitchMin: Number(e.target.value) } })}
              />
              <input
                className="bb-input"
                type="number"
                min={-89}
                max={89}
                step={1}
                disabled={disabled}
                value={tp.pitchMax}
                onChange={(e) => patch({ thirdPerson: { pitchMax: Number(e.target.value) } })}
              />
            </div>
          </label>
          <label className="bb-field" {...helpProps('world.play.thirdPerson.fov')}>
            <span className="bb-field__label">FOV</span>
            <input
              className="bb-input"
              type="number"
              min={30}
              max={120}
              step={1}
              disabled={disabled}
              value={tp.fov}
              onChange={(e) => patch({ thirdPerson: { fov: Number(e.target.value) } })}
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
            <input
              className="bb-input"
              type="number"
              min={200}
              max={8000}
              step={50}
              disabled={disabled}
              value={iso.distance}
              onChange={(e) => patch({ isometric: { distance: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.isometric.pitch')}>
            <span className="bb-field__label">Pitch (deg)</span>
            <input
              className="bb-input"
              type="number"
              min={10}
              max={89}
              step={1}
              disabled={disabled}
              value={iso.pitchDegrees}
              onChange={(e) => patch({ isometric: { pitchDegrees: Number(e.target.value) } })}
            />
          </label>
          <label className="bb-field" {...helpProps('world.play.isometric.yaw')}>
            <span className="bb-field__label">Yaw (deg)</span>
            <input
              className="bb-input"
              type="number"
              min={-180}
              max={180}
              step={1}
              disabled={disabled}
              value={iso.yawDegrees}
              onChange={(e) => patch({ isometric: { yawDegrees: Number(e.target.value) } })}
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
            <input
              className="bb-input"
              type="number"
              min={100}
              max={5000}
              step={50}
              disabled={disabled || iso.orthographic === false}
              value={iso.orthoSize}
              onChange={(e) => patch({ isometric: { orthoSize: Number(e.target.value) } })}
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
