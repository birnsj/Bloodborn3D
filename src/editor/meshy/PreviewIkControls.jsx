import { helpProps } from '../../ui/hoverHelp/helpProps.js';

const HELP = {
  animation: {
    plantFeet: helpProps('animation.plantFeet'),
    plantLeft: helpProps('animation.plantLeft'),
    plantRight: helpProps('animation.plantRight'),
    plantFloorOffset: helpProps('animation.plantFloorOffset'),
    plantFeetBlend: helpProps('animation.plantFeetBlend'),
    plantHands: helpProps('animation.plantHands'),
    plantHandLeft: helpProps('animation.plantHandLeft'),
    plantHandRight: helpProps('animation.plantHandRight'),
    plantHandsBlend: helpProps('animation.plantHandsBlend'),
    lookAt: helpProps('animation.lookAt'),
    lookAtBlend: helpProps('animation.lookAtBlend'),
  },
  characters: {
    plantFeet: helpProps('characters.plantFeet'),
    plantLeft: helpProps('characters.plantLeft'),
    plantRight: helpProps('characters.plantRight'),
    plantFloorOffset: helpProps('characters.plantFloorOffset'),
    plantFeetBlend: helpProps('characters.plantFeetBlend'),
    plantHands: helpProps('characters.plantHands'),
    plantHandLeft: helpProps('characters.plantHandLeft'),
    plantHandRight: helpProps('characters.plantHandRight'),
    plantHandsBlend: helpProps('characters.plantHandsBlend'),
    lookAt: helpProps('characters.lookAt'),
    lookAtBlend: helpProps('characters.lookAtBlend'),
  },
};

const FLOOR_MIN = -0.5;
const FLOOR_MAX = 0.5;

function clampFloor(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.max(FLOOR_MIN, Math.min(FLOOR_MAX, v));
}

function clampBlend(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(1, v));
}

function VerticalSlider({
  help,
  value,
  onChange,
  disabled,
  ariaLabel,
  min = 0,
  max = 1,
  step = 0.05,
  format = (n) => n.toFixed(2),
}) {
  const n = Number(value);
  const clamped = Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  return (
    <label className="bb-preview-ik__vfield" {...help}>
      <input
        type="range"
        className="bb-preview-ik__vslider"
        orient="vertical"
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-label={ariaLabel}
        aria-orientation="vertical"
        onChange={(e) => onChange?.(Number(e.target.value))}
      />
      <span className="bb-preview-ik__vvalue">{format(clamped)}</span>
    </label>
  );
}

/**
 * Shared Characters / Animation Preview IK fields (session measuringRigStore).
 * @param {'animation'|'characters'} helpNs
 */
export function PreviewIkControls({
  helpNs = 'animation',
  busy = false,
  plantFeet = false,
  onPlantFeet = null,
  plantLeft = true,
  onPlantLeft = null,
  plantRight = true,
  onPlantRight = null,
  plantFeetBlend = 1,
  onPlantFeetBlend = null,
  plantFloorOffset = 0,
  onPlantFloorOffset = null,
  plantHands = false,
  onPlantHands = null,
  plantHandLeft = true,
  onPlantHandLeft = null,
  plantHandRight = true,
  onPlantHandRight = null,
  plantHandsBlend = 1,
  onPlantHandsBlend = null,
  lookAt = false,
  onLookAt = null,
  lookAtBlend = 1,
  onLookAtBlend = null,
}) {
  const h = HELP[helpNs] || HELP.animation;

  return (
    <div className="bb-preview-ik">
      <div className="bb-preview-ik__columns">
        <div className="bb-preview-ik__col">
          <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.plantFeet}>
            <input
              type="checkbox"
              disabled={busy}
              checked={Boolean(plantFeet)}
              onChange={(e) => onPlantFeet?.(e.target.checked)}
            />
            <span>Plant feet</span>
          </label>
          <span className="bb-preview-ik__caption">Strength</span>
          <VerticalSlider
            help={h.plantFeetBlend}
            value={clampBlend(plantFeetBlend)}
            onChange={(v) => onPlantFeetBlend?.(clampBlend(v))}
            disabled={busy || !plantFeet}
            ariaLabel="Feet IK strength"
          />
          {plantFeet && (
            <div className="bb-preview-ik__extras">
              <label className="bb-field bb-field--row" {...h.plantLeft}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={plantLeft !== false}
                  onChange={(e) => onPlantLeft?.(e.target.checked)}
                />
                <span>Left</span>
              </label>
              <label className="bb-field bb-field--row" {...h.plantRight}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={plantRight !== false}
                  onChange={(e) => onPlantRight?.(e.target.checked)}
                />
                <span>Right</span>
              </label>
              <span className="bb-preview-ik__caption">Floor (m)</span>
              <VerticalSlider
                help={h.plantFloorOffset}
                value={clampFloor(plantFloorOffset)}
                onChange={(v) => onPlantFloorOffset?.(clampFloor(v))}
                disabled={busy}
                min={FLOOR_MIN}
                max={FLOOR_MAX}
                step={0.01}
                ariaLabel="Floor offset meters"
                format={(n) => `${n.toFixed(2)} m`}
              />
            </div>
          )}
        </div>

        <div className="bb-preview-ik__col">
          <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.plantHands}>
            <input
              type="checkbox"
              disabled={busy}
              checked={Boolean(plantHands)}
              onChange={(e) => onPlantHands?.(e.target.checked)}
            />
            <span>Plant hands</span>
          </label>
          <span className="bb-preview-ik__caption">Strength</span>
          <VerticalSlider
            help={h.plantHandsBlend}
            value={clampBlend(plantHandsBlend)}
            onChange={(v) => onPlantHandsBlend?.(clampBlend(v))}
            disabled={busy || !plantHands}
            ariaLabel="Hands IK strength"
          />
          {plantHands && (
            <div className="bb-preview-ik__extras">
              <label className="bb-field bb-field--row" {...h.plantHandLeft}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={plantHandLeft !== false}
                  onChange={(e) => onPlantHandLeft?.(e.target.checked)}
                />
                <span>Left</span>
              </label>
              <label className="bb-field bb-field--row" {...h.plantHandRight}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={plantHandRight !== false}
                  onChange={(e) => onPlantHandRight?.(e.target.checked)}
                />
                <span>Right</span>
              </label>
            </div>
          )}
        </div>

        <div className="bb-preview-ik__col">
          <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.lookAt}>
            <input
              type="checkbox"
              disabled={busy}
              checked={Boolean(lookAt)}
              onChange={(e) => onLookAt?.(e.target.checked)}
            />
            <span>Look at camera</span>
          </label>
          <span className="bb-preview-ik__caption">Strength</span>
          <VerticalSlider
            help={h.lookAtBlend}
            value={clampBlend(lookAtBlend)}
            onChange={(v) => onLookAtBlend?.(clampBlend(v))}
            disabled={busy || !lookAt}
            ariaLabel="Look-at IK strength"
          />
        </div>
      </div>
    </div>
  );
}
