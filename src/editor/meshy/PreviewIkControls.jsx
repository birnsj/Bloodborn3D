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

function HorizontalSlider({
  label,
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
    <label className="bb-preview-ik__slider-row" {...help}>
      <span className="bb-preview-ik__slider-label">{label}</span>
      <input
        type="range"
        className="bb-preview-ik__hslider"
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-label={ariaLabel}
        onChange={(e) => onChange?.(Number(e.target.value))}
      />
      <span className="bb-preview-ik__hvalue">{format(clamped)}</span>
    </label>
  );
}

function SideChecks({
  leftHelp,
  rightHelp,
  leftChecked,
  rightChecked,
  leftLabel = 'Left',
  rightLabel = 'Right',
  busy,
  onLeft,
  onRight,
}) {
  return (
    <div className="bb-preview-ik__sides">
      <label className="bb-field bb-field--row" {...leftHelp}>
        <input
          type="checkbox"
          disabled={busy}
          checked={leftChecked !== false}
          onChange={(e) => onLeft?.(e.target.checked)}
        />
        <span>{leftLabel}</span>
      </label>
      <label className="bb-field bb-field--row" {...rightHelp}>
        <input
          type="checkbox"
          disabled={busy}
          checked={rightChecked !== false}
          onChange={(e) => onRight?.(e.target.checked)}
        />
        <span>{rightLabel}</span>
      </label>
    </div>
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
      <section className="bb-preview-ik__block">
        <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.plantFeet}>
          <input
            type="checkbox"
            disabled={busy}
            checked={Boolean(plantFeet)}
            onChange={(e) => onPlantFeet?.(e.target.checked)}
          />
          <span>Plant feet</span>
        </label>
        <HorizontalSlider
          label="Strength"
          help={h.plantFeetBlend}
          value={clampBlend(plantFeetBlend)}
          onChange={(v) => onPlantFeetBlend?.(clampBlend(v))}
          disabled={busy || !plantFeet}
          ariaLabel="Feet IK strength"
        />
        {plantFeet && (
          <>
            <SideChecks
              leftHelp={h.plantLeft}
              rightHelp={h.plantRight}
              leftChecked={plantLeft}
              rightChecked={plantRight}
              leftLabel="Left foot"
              rightLabel="Right foot"
              busy={busy}
              onLeft={onPlantLeft}
              onRight={onPlantRight}
            />
            <HorizontalSlider
              label="Floor"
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
          </>
        )}
      </section>

      <section className="bb-preview-ik__block">
        <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.plantHands}>
          <input
            type="checkbox"
            disabled={busy}
            checked={Boolean(plantHands)}
            onChange={(e) => onPlantHands?.(e.target.checked)}
          />
          <span>Plant hands</span>
        </label>
        <HorizontalSlider
          label="Strength"
          help={h.plantHandsBlend}
          value={clampBlend(plantHandsBlend)}
          onChange={(v) => onPlantHandsBlend?.(clampBlend(v))}
          disabled={busy || !plantHands}
          ariaLabel="Hands IK strength"
        />
        {plantHands && (
          <SideChecks
            leftHelp={h.plantHandLeft}
            rightHelp={h.plantHandRight}
            leftChecked={plantHandLeft}
            rightChecked={plantHandRight}
            leftLabel="Left hand"
            rightLabel="Right hand"
            busy={busy}
            onLeft={onPlantHandLeft}
            onRight={onPlantHandRight}
          />
        )}
      </section>

      <section className="bb-preview-ik__block">
        <label className="bb-field bb-field--row bb-preview-ik__toggle" {...h.lookAt}>
          <input
            type="checkbox"
            disabled={busy}
            checked={Boolean(lookAt)}
            onChange={(e) => onLookAt?.(e.target.checked)}
          />
          <span>Look at camera</span>
        </label>
        <HorizontalSlider
          label="Strength"
          help={h.lookAtBlend}
          value={clampBlend(lookAtBlend)}
          onChange={(v) => onLookAtBlend?.(clampBlend(v))}
          disabled={busy || !lookAt}
          ariaLabel="Look-at IK strength"
        />
      </section>
    </div>
  );
}
