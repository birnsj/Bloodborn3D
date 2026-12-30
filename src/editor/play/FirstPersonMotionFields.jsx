import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { DEFAULT_WORLD_PLAY } from '../../core/worldPlay.js';

function MotionToggle({ id, label, checked, disabled, onChange }) {
  return (
    <label className="bb-field bb-field--row" {...helpProps(id)}>
      <input
        type="checkbox"
        disabled={disabled}
        checked={Boolean(checked)}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span className="bb-field__label">{label}</span>
    </label>
  );
}

/**
 * First-person Gun Lag, Gun Sway, and Head Bob fields.
 * Shared by World Settings, Controllers, and Characters Play / Camera.
 */
export function FirstPersonMotionFields({
  motion,
  disabled = false,
  rowClass = 'bb-field',
  Row = 'label',
  number,
  onPatch,
}) {
  const value = motion || DEFAULT_WORLD_PLAY.firstPerson.motion;
  const lag = value.gunLag || DEFAULT_WORLD_PLAY.firstPerson.motion.gunLag;
  const sway = value.gunSway || DEFAULT_WORLD_PLAY.firstPerson.motion.gunSway;
  const bob = value.headBob || DEFAULT_WORLD_PLAY.firstPerson.motion.headBob;
  const patchLag = (partial) => onPatch?.({ gunLag: partial });
  const patchSway = (partial) => onPatch?.({ gunSway: partial });
  const patchBob = (partial) => onPatch?.({ headBob: partial });

  const field = (props) => (
    <Row className={rowClass} {...helpProps(props.helpId)}>
      <span className="bb-field__label">{props.label}</span>
      {number({
        fieldKey: props.fieldKey,
        label: props.label,
        min: props.min,
        max: props.max,
        step: props.step,
        value: props.value,
        disabled,
        onLive: props.onLive,
        onChange: props.onChange,
      })}
    </Row>
  );

  return (
    <>
      <Collapsible
        title="Gun Lag"
        storageKey="world.play.firstPerson.motion.gunLag"
        helpId="world.play.firstPerson.motion.gunLag"
        defaultOpen={false}
      >
        <MotionToggle
          id="world.play.firstPerson.motion.gunLag.enabled"
          label="Enable Gun Lag"
          checked={lag.enabled}
          disabled={disabled}
          onChange={(enabled) => patchLag({ enabled })}
        />
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.horizontal',
          fieldKey: 'play.fp.lag.horizontal',
          label: 'Horizontal lag',
          min: 0, max: 8, step: 0.1, value: lag.horizontal,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { horizontal: v } } } }),
          onChange: (v) => patchLag({ horizontal: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.vertical',
          fieldKey: 'play.fp.lag.vertical',
          label: 'Vertical lag',
          min: 0, max: 8, step: 0.1, value: lag.vertical,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { vertical: v } } } }),
          onChange: (v) => patchLag({ vertical: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.rotation',
          fieldKey: 'play.fp.lag.rotation',
          label: 'Rotational lag',
          min: 0, max: 12, step: 0.1, value: lag.rotation,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { rotation: v } } } }),
          onChange: (v) => patchLag({ rotation: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.maxDisplacement',
          fieldKey: 'play.fp.lag.maxDisplacement',
          label: 'Max displacement',
          min: 0, max: 20, step: 0.1, value: lag.maxDisplacement,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { maxDisplacement: v } } } }),
          onChange: (v) => patchLag({ maxDisplacement: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.maxRotation',
          fieldKey: 'play.fp.lag.maxRotation',
          label: 'Max rotation',
          min: 0, max: 20, step: 0.1, value: lag.maxRotation,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { maxRotation: v } } } }),
          onChange: (v) => patchLag({ maxRotation: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunLag.recovery',
          fieldKey: 'play.fp.lag.recovery',
          label: 'Recovery speed',
          min: 0.5, max: 40, step: 0.5, value: lag.recovery,
          onLive: (v) => ({ firstPerson: { motion: { gunLag: { recovery: v } } } }),
          onChange: (v) => patchLag({ recovery: v }),
        })}
      </Collapsible>

      <Collapsible
        title="Gun Sway"
        storageKey="world.play.firstPerson.motion.gunSway"
        helpId="world.play.firstPerson.motion.gunSway"
        defaultOpen={false}
      >
        <MotionToggle
          id="world.play.firstPerson.motion.gunSway.enabled"
          label="Enable Gun Sway"
          checked={sway.enabled}
          disabled={disabled}
          onChange={(enabled) => patchSway({ enabled })}
        />
        {field({
          helpId: 'world.play.firstPerson.motion.gunSway.horizontal',
          fieldKey: 'play.fp.sway.horizontal',
          label: 'Horizontal displacement',
          min: 0, max: 12, step: 0.1, value: sway.horizontal,
          onLive: (v) => ({ firstPerson: { motion: { gunSway: { horizontal: v } } } }),
          onChange: (v) => patchSway({ horizontal: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunSway.vertical',
          fieldKey: 'play.fp.sway.vertical',
          label: 'Vertical displacement',
          min: 0, max: 12, step: 0.1, value: sway.vertical,
          onLive: (v) => ({ firstPerson: { motion: { gunSway: { vertical: v } } } }),
          onChange: (v) => patchSway({ vertical: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunSway.rotation',
          fieldKey: 'play.fp.sway.rotation',
          label: 'Rotation amount',
          min: 0, max: 12, step: 0.1, value: sway.rotation,
          onLive: (v) => ({ firstPerson: { motion: { gunSway: { rotation: v } } } }),
          onChange: (v) => patchSway({ rotation: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunSway.frequency',
          fieldKey: 'play.fp.sway.frequency',
          label: 'Frequency',
          min: 0.2, max: 6, step: 0.1, value: sway.frequency,
          onLive: (v) => ({ firstPerson: { motion: { gunSway: { frequency: v } } } }),
          onChange: (v) => patchSway({ frequency: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.gunSway.smoothing',
          fieldKey: 'play.fp.sway.smoothing',
          label: 'Smoothing',
          min: 0.5, max: 40, step: 0.5, value: sway.smoothing,
          onLive: (v) => ({ firstPerson: { motion: { gunSway: { smoothing: v } } } }),
          onChange: (v) => patchSway({ smoothing: v }),
        })}
      </Collapsible>

      <Collapsible
        title="Head Bob"
        storageKey="world.play.firstPerson.motion.headBob"
        helpId="world.play.firstPerson.motion.headBob"
        defaultOpen={false}
      >
        <MotionToggle
          id="world.play.firstPerson.motion.headBob.enabled"
          label="Enable Head Bob"
          checked={bob.enabled}
          disabled={disabled}
          onChange={(enabled) => patchBob({ enabled })}
        />
        {field({
          helpId: 'world.play.firstPerson.motion.headBob.horizontal',
          fieldKey: 'play.fp.bob.horizontal',
          label: 'Horizontal amplitude',
          min: 0, max: 12, step: 0.1, value: bob.horizontal,
          onLive: (v) => ({ firstPerson: { motion: { headBob: { horizontal: v } } } }),
          onChange: (v) => patchBob({ horizontal: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.headBob.vertical',
          fieldKey: 'play.fp.bob.vertical',
          label: 'Vertical amplitude',
          min: 0, max: 12, step: 0.1, value: bob.vertical,
          onLive: (v) => ({ firstPerson: { motion: { headBob: { vertical: v } } } }),
          onChange: (v) => patchBob({ vertical: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.headBob.frequency',
          fieldKey: 'play.fp.bob.frequency',
          label: 'Frequency',
          min: 0.2, max: 6, step: 0.1, value: bob.frequency,
          onLive: (v) => ({ firstPerson: { motion: { headBob: { frequency: v } } } }),
          onChange: (v) => patchBob({ frequency: v }),
        })}
        {field({
          helpId: 'world.play.firstPerson.motion.headBob.smoothing',
          fieldKey: 'play.fp.bob.smoothing',
          label: 'Smoothing',
          min: 0.5, max: 40, step: 0.5, value: bob.smoothing,
          onLive: (v) => ({ firstPerson: { motion: { headBob: { smoothing: v } } } }),
          onChange: (v) => patchBob({ smoothing: v }),
        })}
      </Collapsible>
    </>
  );
}
